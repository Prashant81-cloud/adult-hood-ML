import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import '../../features/auth/auth_controller.dart';
import '../../features/onboarding/language_onboarding_controller.dart';
import '../providers/app_providers.dart';

final RegExp _skipTranslateRegex = RegExp(
  r'^(\s*|[\d\s.,:/+\-()•%]+|[A-Z]{2,5}-\d{8}-[A-F0-9]{4,}|AHID-[A-Z0-9-]+|[^\s@]+@[^\s@]+\.[^\s@]+|https?://\S+|adultHOOD)$',
  caseSensitive: false,
);

bool _shouldSkipTranslate(String text) {
  final trimmed = text.trim();
  if (trimmed.length < 2) return true;
  if (_skipTranslateRegex.hasMatch(trimmed)) return true;
  return false;
}

/// Active app language code for the signed-in senior (defaults to 'en').
final activeLanguageProvider = Provider<String>((ref) {
  final user = ref.watch(authControllerProvider).user;
  final onboarding = ref.watch(languageOnboardingProvider);
  if (user == null) return 'en';
  return onboarding.selectedLanguageFor(user.id) ??
      (user.preferredLanguage == 'hi' ? 'hi' : 'en');
});

final activeLanguageMetaProvider = Provider<IndianLanguageOption>((ref) {
  final code = ref.watch(activeLanguageProvider);
  return kSeniorOnboardingLanguages.firstWhere(
    (l) => l.code == code,
    orElse: () => kSeniorOnboardingLanguages.first,
  );
});

class AppTranslatorState {
  const AppTranslatorState({
    this.language = 'en',
    this.version = 0,
    this.isTranslating = false,
  });

  final String language;
  final int version;
  final bool isTranslating;
}

class AppTranslatorController extends Notifier<AppTranslatorState> {
  static const _cacheFileName = 'senior_i18n_cache_v1.json';

  final Map<String, Map<String, String>> _cache = {};
  final Set<String> _pending = {};
  final Set<String> _inFlight = {};
  final Map<String, DateTime> _failedUntil = {};
  Timer? _flushTimer;
  bool _cacheLoaded = false;

  @override
  AppTranslatorState build() {
    final lang = ref.watch(activeLanguageProvider);
    ref.onDispose(() {
      _flushTimer?.cancel();
    });
    if (!_cacheLoaded) {
      Future.microtask(_loadCache);
    }
    return AppTranslatorState(language: lang);
  }

  Future<File> _cacheFile() async {
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/$_cacheFileName');
  }

  Future<void> _loadCache() async {
    _cacheLoaded = true;
    try {
      final file = await _cacheFile();
      if (!await file.exists()) return;
      final decoded = jsonDecode(await file.readAsString());
      if (decoded is Map) {
        for (final entry in decoded.entries) {
          final lang = entry.key.toString();
          final inner = entry.value;
          if (inner is Map) {
            _cache[lang] = inner.map(
              (k, v) => MapEntry(k.toString(), v.toString()),
            );
          }
        }
      }
      state = AppTranslatorState(
        language: state.language,
        version: state.version + 1,
        isTranslating: state.isTranslating,
      );
    } catch (_) {
      // Ignore cache read errors.
    }
  }

  Future<void> _saveCache() async {
    try {
      final file = await _cacheFile();
      await file.writeAsString(jsonEncode(_cache));
    } catch (_) {
      // Ignore cache write errors.
    }
  }

  /// Synchronously returns the cached translation for [text] (or [text] while
  /// queueing a batched background translation request).
  String tr(String text) {
    final lang = state.language;
    final trimmed = text.trim();
    if (lang == 'en' || trimmed.isEmpty || _shouldSkipTranslate(trimmed)) {
      return text;
    }

    final langCache = _cache[lang];
    final hit = langCache?[trimmed];
    if (hit != null && hit.isNotEmpty) {
      return hit;
    }

    final flightKey = '$lang::$trimmed';
    final cooldownUntil = _failedUntil[flightKey];
    if (cooldownUntil != null && DateTime.now().isBefore(cooldownUntil)) {
      return text;
    }
    if (!_inFlight.contains(flightKey)) {
      _pending.add(trimmed);
      _scheduleFlush(lang);
    }
    return text;
  }

  void _scheduleFlush(String lang) {
    _flushTimer?.cancel();
    _flushTimer = Timer(const Duration(milliseconds: 70), () {
      unawaited(_flushPending(lang));
    });
  }

  Future<void> _flushPending(String lang) async {
    if (_pending.isEmpty || state.language != lang) return;

    final batch = _pending.take(60).toList();
    _pending.removeAll(batch);
    if (_pending.isNotEmpty) {
      _scheduleFlush(lang);
    }

    for (final s in batch) {
      _inFlight.add('$lang::$s');
    }

    state = AppTranslatorState(
      language: state.language,
      version: state.version,
      isTranslating: true,
    );

    var changed = false;
    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/translate',
        data: {
          'targetLanguage': lang,
          'sourceLanguage': 'en',
          'texts': batch,
        },
      );

      final translations = (data['translations'] as List<dynamic>? ?? []);
      final langCache = _cache.putIfAbsent(lang, () => <String, String>{});
      for (var i = 0; i < batch.length && i < translations.length; i++) {
        final translated = translations[i]?.toString().trim() ?? '';
        if (translated.isNotEmpty) {
          langCache[batch[i]] = translated;
          _failedUntil.remove('$lang::${batch[i]}');
          if (translated != batch[i]) {
            changed = true;
          }
        }
      }
      if (changed) {
        unawaited(_saveCache());
      }
    } catch (_) {
      // Back off for 30s on failure so we never hammer an offline/missing endpoint.
      final retryAt = DateTime.now().add(const Duration(seconds: 30));
      for (final s in batch) {
        _failedUntil['$lang::$s'] = retryAt;
      }
    } finally {
      for (final s in batch) {
        _inFlight.remove('$lang::$s');
      }
      if (state.language == lang) {
        state = AppTranslatorState(
          language: state.language,
          version: changed ? state.version + 1 : state.version,
          isTranslating: _inFlight.isNotEmpty,
        );
      }
    }
  }

  /// Directly translates a single string (used for VoiceFlowEngine replies so
  /// the agent always responds in the exact language the user spoke).
  Future<String> translateDirect(String text, String targetLanguage) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty ||
        targetLanguage == 'en' ||
        _shouldSkipTranslate(trimmed)) {
      return text;
    }

    final cached = _cache[targetLanguage]?[trimmed];
    if (cached != null && cached.isNotEmpty) {
      return cached;
    }

    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/translate',
        data: {
          'targetLanguage': targetLanguage,
          'sourceLanguage': 'en',
          'texts': [trimmed],
        },
      );
      final translations = (data['translations'] as List<dynamic>? ?? []);
      final translated = translations.isNotEmpty
          ? (translations.first?.toString().trim() ?? '')
          : '';
      if (translated.isNotEmpty) {
        _cache.putIfAbsent(targetLanguage, () => <String, String>{})[trimmed] =
            translated;
        unawaited(_saveCache());
        return translated;
      }
    } catch (_) {
      // Fall back to original string on network failure.
    }
    return text;
  }
}

final appTranslatorProvider =
    NotifierProvider<AppTranslatorController, AppTranslatorState>(
  AppTranslatorController.new,
);

/// Drop-in reactive translated Text widget for senior screens.
class TText extends ConsumerWidget {
  const TText(
    this.text, {
    super.key,
    this.style,
    this.textAlign,
    this.maxLines,
    this.overflow,
  });

  final String text;
  final TextStyle? style;
  final TextAlign? textAlign;
  final int? maxLines;
  final TextOverflow? overflow;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final translated = ref.read(appTranslatorProvider.notifier).tr(text);
    return Text(
      translated,
      style: style,
      textAlign: textAlign,
      maxLines: maxLines,
      overflow: overflow,
    );
  }
}
