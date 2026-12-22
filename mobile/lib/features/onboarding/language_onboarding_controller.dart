import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

class IndianLanguageOption {
  const IndianLanguageOption({
    required this.code,
    required this.name,
    required this.nativeName,
    this.isPrimary = false,
    this.rtl = false,
  });

  final String code;
  final String name;
  final String nativeName;
  final bool isPrimary;
  final bool rtl;
}

/// English + all 22 Eighth Schedule languages of India.
const List<IndianLanguageOption> kSeniorOnboardingLanguages = [
  IndianLanguageOption(
    code: 'en',
    name: 'English',
    nativeName: 'English',
    isPrimary: true,
  ),
  IndianLanguageOption(
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    isPrimary: true,
  ),
  IndianLanguageOption(code: 'as', name: 'Assamese', nativeName: 'অসমীয়া'),
  IndianLanguageOption(code: 'bn', name: 'Bengali', nativeName: 'বাংলা'),
  IndianLanguageOption(code: 'brx', name: 'Bodo', nativeName: 'बड़ो'),
  IndianLanguageOption(code: 'doi', name: 'Dogri', nativeName: 'डोगरी'),
  IndianLanguageOption(code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી'),
  IndianLanguageOption(code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ'),
  IndianLanguageOption(code: 'ks', name: 'Kashmiri', nativeName: 'कॉशुर / کٲشُر'),
  IndianLanguageOption(code: 'kok', name: 'Konkani', nativeName: 'कोंकणी'),
  IndianLanguageOption(code: 'mai', name: 'Maithili', nativeName: 'मैथिली'),
  IndianLanguageOption(code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം'),
  IndianLanguageOption(code: 'mni', name: 'Manipuri (Meitei)', nativeName: 'মৈতৈলোন্'),
  IndianLanguageOption(code: 'mr', name: 'Marathi', nativeName: 'मराठी'),
  IndianLanguageOption(code: 'ne', name: 'Nepali', nativeName: 'नेपाली'),
  IndianLanguageOption(code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ'),
  IndianLanguageOption(code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ'),
  IndianLanguageOption(code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्'),
  IndianLanguageOption(code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ'),
  IndianLanguageOption(code: 'sd', name: 'Sindhi', nativeName: 'सिन्धी / سنڌي'),
  IndianLanguageOption(code: 'ta', name: 'Tamil', nativeName: 'தமிழ்'),
  IndianLanguageOption(code: 'te', name: 'Telugu', nativeName: 'తెలుగు'),
  IndianLanguageOption(
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    rtl: true,
  ),
];

IndianLanguageOption languageMetaForCode(String code) {
  return kSeniorOnboardingLanguages.firstWhere(
    (l) => l.code == code,
    orElse: () => kSeniorOnboardingLanguages.first,
  );
}

class LanguageOnboardingState {
  const LanguageOnboardingState({
    this.isLoaded = false,
    this.selectedByUser = const {},
  });

  final bool isLoaded;
  final Map<String, String> selectedByUser;

  bool isCompletedFor(String userId) => selectedByUser.containsKey(userId);
  String? selectedLanguageFor(String userId) => selectedByUser[userId];
}

class LanguageOnboardingController extends Notifier<LanguageOnboardingState> {
  static const _fileName = 'senior_language_onboarding_v1.json';

  @override
  LanguageOnboardingState build() {
    Future.microtask(_load);
    return const LanguageOnboardingState();
  }

  Future<File> _storageFile() async {
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/$_fileName');
  }

  Future<void> _load() async {
    try {
      final file = await _storageFile();
      if (!await file.exists()) {
        state = const LanguageOnboardingState(isLoaded: true);
        return;
      }
      final raw = await file.readAsString();
      final decoded = jsonDecode(raw);
      final map = <String, String>{};
      if (decoded is Map) {
        for (final entry in decoded.entries) {
          final key = entry.key.toString();
          final val = entry.value;
          if (val is String && val.isNotEmpty) {
            map[key] = val;
          } else if (val is List && val.isNotEmpty) {
            map[key] = val.first.toString();
          }
        }
      }
      state = LanguageOnboardingState(isLoaded: true, selectedByUser: map);
    } catch (_) {
      state = const LanguageOnboardingState(isLoaded: true);
    }
  }

  Future<void> setLanguageForUser(String userId, String code) async {
    final nextMap = Map<String, String>.from(state.selectedByUser);
    nextMap[userId] = code;
    state = LanguageOnboardingState(isLoaded: true, selectedByUser: nextMap);
    try {
      final file = await _storageFile();
      await file.writeAsString(jsonEncode(nextMap));
    } catch (_) {
      // Ignore disk write errors silently.
    }
  }

  Future<void> completeForUser(String userId, String code) =>
      setLanguageForUser(userId, code);
}

final languageOnboardingProvider =
    NotifierProvider<LanguageOnboardingController, LanguageOnboardingState>(
  LanguageOnboardingController.new,
);
