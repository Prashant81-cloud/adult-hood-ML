import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

import '../../core/constants/app_constants.dart';
import '../../core/i18n/app_translator.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../grievances/grievances_screen.dart';
import '../onboarding/language_onboarding_screen.dart';
import 'voice_flow_engine.dart';
import 'voice_navigation_controller.dart';

class _ChatMessage {
  _ChatMessage({
    required this.id,
    required this.role,
    required this.text,
    required this.language,
    this.grievanceResult,
  });

  final String id;
  final String role; // 'user' | 'assistant'
  final String text;
  final String language; // 'en' | 'hi'
  final Map<String, dynamic>? grievanceResult;
}

class FloatingVoiceAssistant extends ConsumerStatefulWidget {
  const FloatingVoiceAssistant({super.key});

  @override
  ConsumerState<FloatingVoiceAssistant> createState() =>
      _FloatingVoiceAssistantState();
}

class _FloatingVoiceAssistantState
    extends ConsumerState<FloatingVoiceAssistant> {
  final AudioRecorder _audioRecorder = AudioRecorder();
  final AudioPlayer _audioPlayer = AudioPlayer();
  final FlutterTts _tts = FlutterTts();
  final TextEditingController _inputCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  bool _isOpen = false;
  bool _isListening = false;
  bool _isTranscribing = false;
  bool _voiceEnabled = true;
  bool _isProcessing = false;
  bool _isConfirming = false;
  bool _abortedManually = false;
  bool _autoListenNext = false;

  late String _language;
  String? _error;
  String? _currentRecordingPath;
  DateTime? _recordingStartedAt;
  Timer? _maxRecordTimer;

  VoiceFlowSession _flowSession = const VoiceFlowSession();
  late List<_ChatMessage> _messages;
  Map<String, dynamic> _draft = {};
  String? _pendingMissingField;
  bool _needsConfirmation = false;
  String? _confirmationSummary;

  int _speakSeq = 0;
  StreamSubscription<void>? _audioCompleteSub;
  StreamSubscription<VoiceSubmissionResult>? _resultSub;

  @override
  void initState() {
    super.initState();
    _language = ref.read(activeLanguageProvider);
    _flowSession = VoiceFlowSession(language: _language == 'hi' ? 'hi' : 'en');
    _messages = [_welcomeMessage(_language)];
    _initAudio();

    _resultSub =
        ref.read(voiceNavigationProvider.notifier).submissionResults.listen(
      (result) async {
        if (!mounted) return;
        final targetLang = _language;
        final localized = targetLang == 'en'
            ? result.message
            : await ref
                .read(appTranslatorProvider.notifier)
                .translateDirect(result.message, targetLang);
        if (!mounted) return;
        setState(() {
          _messages = [
            ..._messages,
            _ChatMessage(
              id: 'res-${DateTime.now().millisecondsSinceEpoch}',
              role: 'assistant',
              text: localized,
              language: targetLang,
            ),
          ];
        });
        _scrollToBottom();
        unawaited(_speak(localized, targetLang, listenAfter: false));
      },
    );
  }

  void _handleSpeechFinished() {
    if (!mounted || !_isOpen || _abortedManually) return;
    if (_autoListenNext) {
      _autoListenNext = false;
      Future.delayed(const Duration(milliseconds: 350), () {
        if (mounted &&
            _isOpen &&
            !_isListening &&
            !_isTranscribing &&
            !_isProcessing) {
          _startListening();
        }
      });
    }
  }

  Future<void> _initAudio() async {
    try {
      await _tts.setSpeechRate(0.47);
      _tts.setCompletionHandler(_handleSpeechFinished);
      _audioCompleteSub = _audioPlayer.onPlayerComplete.listen((_) {
        _handleSpeechFinished();
      });
    } catch (_) {
      // TTS initialization errors are non-fatal; text responses stay visible.
    }
  }

  Future<void> _deleteTempFile(String? path) async {
    if (path == null || path.isEmpty) return;
    try {
      final f = File(path);
      if (await f.exists()) {
        await f.delete();
      }
    } catch (_) {}
  }

  @override
  void dispose() {
    _resultSub?.cancel();
    _audioCompleteSub?.cancel();
    _maxRecordTimer?.cancel();
    final leftover = _currentRecordingPath;
    _currentRecordingPath = null;
    if (leftover != null) {
      unawaited(_deleteTempFile(leftover));
    }
    unawaited(_audioRecorder.dispose());
    unawaited(_audioPlayer.dispose());
    _tts.stop();
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  _ChatMessage _welcomeMessage(String lang) {
    return _ChatMessage(
      id: 'welcome',
      role: 'assistant',
      language: lang,
      text: lang == 'hi'
          ? 'नमस्ते! बोलें जैसे "पेंशन की समस्या की शिकायत करनी है", "दवाई चाहिए", या "वेलनेस चेक-इन" — मैं खुद सही पेज खोलकर फ़ॉर्म भरूँगा।'
          : 'Hello! Try saying "I want to report a problem for my pension", "I need medicine delivery", or "daily check-in" — I will navigate, fill the form live, and ask before submitting.',
    );
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _stopTts() async {
    _speakSeq += 1;
    try {
      await _audioPlayer.stop();
    } catch (_) {}
    try {
      await _tts.stop();
    } catch (_) {}
  }

  Future<void> _speak(
    String text,
    String lang, {
    required bool listenAfter,
  }) async {
    _autoListenNext = listenAfter;
    if (!_voiceEnabled) {
      if (listenAfter && _isOpen) {
        _autoListenNext = false;
        Future.delayed(const Duration(milliseconds: 450), () {
          if (mounted &&
              _isOpen &&
              !_isListening &&
              !_isTranscribing &&
              !_isProcessing) {
            _startListening();
          }
        });
      }
      return;
    }

    final trimmed = text.trim();
    if (trimmed.isEmpty) return;

    await _stopTts();
    final seq = _speakSeq;

    // 1. Try Bhashini TTS first for natural Indian voices
    try {
      final safeText =
          trimmed.length > 1200 ? trimmed.substring(0, 1200) : trimmed;
      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/tts',
        data: {
          'text': safeText,
          'language': lang,
        },
      );
      if (seq != _speakSeq || !mounted || _abortedManually) return;

      final audioBase64 = (data['audioBase64']?.toString() ?? '').trim();
      final mimeType = data['mimeType']?.toString() ?? 'audio/wav';
      if (audioBase64.isNotEmpty) {
        final bytes = base64Decode(audioBase64);
        await _audioPlayer.play(BytesSource(bytes, mimeType: mimeType));
        return;
      }
    } catch (_) {
      // Fallback transparently to on-device TTS below
    }

    if (seq != _speakSeq || !mounted || _abortedManually) return;

    // 2. Fallback to on-device flutter_tts
    try {
      await _tts.setLanguage(lang == 'hi' ? 'hi-IN' : 'en-IN');
      await _tts.speak(trimmed);
    } catch (_) {
      _autoListenNext = false;
    }
  }

  Future<void> _stopAudio() async {
    _abortedManually = true;
    _autoListenNext = false;
    _maxRecordTimer?.cancel();
    _maxRecordTimer = null;
    try {
      if (_isListening) {
        final stoppedPath = await _audioRecorder.stop();
        await _deleteTempFile(stoppedPath ?? _currentRecordingPath);
        _currentRecordingPath = null;
      }
      await _stopTts();
    } catch (_) {}
    if (mounted) {
      setState(() {
        _isListening = false;
        _isTranscribing = false;
      });
    }
  }

  Future<void> _closeWidget() async {
    await _stopAudio();
    ref.read(voiceNavigationProvider.notifier).clearHighlights();
    if (mounted) setState(() => _isOpen = false);
  }

  Future<void> _startListening() async {
    if (_isListening || _isTranscribing || _isProcessing) return;

    setState(() {
      _error = null;
    });
    _abortedManually = false;
    _autoListenNext = false;
    await _tts.stop();

    try {
      final hasPerm = await _audioRecorder.hasPermission();
      if (!mounted || _abortedManually) return;
      if (!hasPerm) {
        setState(() {
          _error = _language == 'hi'
              ? 'माइक की अनुमति नहीं मिली। कृपया सेटिंग्स में अनुमति दें या नीचे लिखें।'
              : 'Microphone permission denied. Please allow mic access or type below.';
        });
        return;
      }

      final tempDir = await getTemporaryDirectory();
      final path =
          '${tempDir.path}/adulthood_voice_${DateTime.now().millisecondsSinceEpoch}.m4a';
      _currentRecordingPath = path;
      _recordingStartedAt = DateTime.now();

      await _audioRecorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          sampleRate: 16000,
          numChannels: 1,
          bitRate: 32000,
        ),
        path: path,
      );

      if (!mounted || _abortedManually) {
        final stopped = await _audioRecorder.stop();
        await _deleteTempFile(stopped ?? path);
        _currentRecordingPath = null;
        return;
      }

      setState(() => _isListening = true);
      _maxRecordTimer?.cancel();
      _maxRecordTimer = Timer(const Duration(seconds: 25), () {
        if (mounted && _isListening) {
          unawaited(_stopListeningAndTranscribe());
        }
      });
    } catch (_) {
      await _deleteTempFile(_currentRecordingPath);
      _currentRecordingPath = null;
      if (!mounted) return;
      setState(() {
        _isListening = false;
        _error = _language == 'hi'
            ? 'माइक्रोफ़ोन शुरू नहीं हो सका। कृपया नीचे लिखें।'
            : 'Could not start microphone. Please type below.';
      });
    }
  }

  Future<void> _stopListeningAndTranscribe() async {
    _maxRecordTimer?.cancel();
    _maxRecordTimer = null;
    if (!_isListening) return;

    final elapsedMs = _recordingStartedAt != null
        ? DateTime.now().difference(_recordingStartedAt!).inMilliseconds
        : 1000;
    _recordingStartedAt = null;

    setState(() {
      _isListening = false;
      _isTranscribing = true;
      _error = null;
    });

    String? path;
    try {
      final stoppedPath = await _audioRecorder.stop();
      path = stoppedPath ?? _currentRecordingPath;
      _currentRecordingPath = null;

      if (_abortedManually || path == null) {
        if (mounted) setState(() => _isTranscribing = false);
        return;
      }

      final file = File(path);
      if (elapsedMs < 350 || !await file.exists()) {
        if (mounted) {
          setState(() {
            _isTranscribing = false;
            _error = _language == 'hi'
                ? 'आवाज़ बहुत छोटी थी। माइक दबाएँ, बोलें, फिर रोकने के लिए दबाएँ।'
                : 'Recording was too short. Tap mic, speak clearly, then tap stop.';
          });
        }
        return;
      }

      final bytes = await file.readAsBytes();
      if (bytes.length < 512) {
        if (mounted) {
          setState(() {
            _isTranscribing = false;
            _error = _language == 'hi'
                ? 'कोई आवाज़ रिकॉर्ड नहीं हुई। कृपया दोबारा प्रयास करें।'
                : 'No audio captured. Please tap the mic and try again.';
          });
        }
        return;
      }

      final audioBase64 = base64Encode(bytes);
      if (audioBase64.length > 4900000) {
        if (mounted) {
          setState(() {
            _isTranscribing = false;
            _error = _language == 'hi'
                ? 'रिकॉर्डिंग बहुत लंबी हो गई। कृपया थोड़ा छोटा बोलें।'
                : 'Recording was too long. Please speak a shorter message.';
          });
        }
        return;
      }

      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/transcribe',
        data: {
          'audioBase64': audioBase64,
          'mimeType': 'audio/m4a',
          'preferredLanguage': _language,
        },
      );

      final transcript = (data['transcript']?.toString() ?? '').trim();
      final detectedRaw = data['language']?.toString().trim() ?? '';
      final detectedLang =
          detectedRaw.isNotEmpty ? detectedRaw : _language;
      final englishMeaning =
          (data['englishMeaning']?.toString() ?? '').trim();

      if (!mounted || _abortedManually) return;

      if (transcript.isEmpty) {
        setState(() {
          _isTranscribing = false;
          _error = _language == 'hi'
              ? 'आवाज़ स्पष्ट नहीं सुनाई दी। दोबारा बोलें या नीचे लिखें।'
              : 'Could not catch any speech. Please try again or type below.';
        });
        return;
      }

      setState(() {
        _language = detectedLang;
        _isTranscribing = false;
      });
      await _sendMessage(
        transcript,
        languageOverride: detectedLang,
        englishMeaning: englishMeaning.isNotEmpty ? englishMeaning : null,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _isTranscribing = false;
        _error = e.detailedMessage;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isTranscribing = false;
        _error = _language == 'hi'
            ? 'आवाज़ समझने में समस्या आई। दोबारा बोलें या नीचे लिखें।'
            : 'Could not transcribe audio. Please try again or type below.';
      });
    } finally {
      await _deleteTempFile(path);
    }
  }

  Future<void> _toggleFloatingMic() async {
    if (_isOpen) {
      await _closeWidget();
      return;
    }
    setState(() {
      _isOpen = true;
      _error = null;
    });
    _scrollToBottom();
    if (!_isProcessing) {
      await _startListening();
    }
  }

  void _dispatchActions(List<VoiceEngineAction> actions) {
    final nav = ref.read(voiceNavigationProvider.notifier);
    for (final action in actions) {
      switch (action.kind) {
        case VoiceActionKind.navigate:
          nav.navigateTo(
            mainTab: action.mainTab,
            healthSubTab: action.healthSubTab,
            helpSubTab: action.helpSubTab,
            route: action.route,
            highlightForm: action.form,
          );
          break;
        case VoiceActionKind.fillField:
          if (action.form != null &&
              action.field != null &&
              action.value != null) {
            nav.fillField(action.form!, action.field!, action.value!);
          }
          break;
        case VoiceActionKind.focusField:
          if (action.form != null && action.field != null) {
            nav.focusField(action.form!, action.field!);
          }
          break;
        case VoiceActionKind.highlightSubmit:
          if (action.form != null) {
            nav.highlightSubmit(action.form!);
          }
          break;
        case VoiceActionKind.submitForm:
          if (action.form != null) {
            nav.submitForm(action.form!);
          }
          break;
        case VoiceActionKind.openEmergencyConfirm:
          nav.openEmergencyConfirm();
          break;
        case VoiceActionKind.searchWelfare:
          nav.searchWelfare(action.value?.toString() ?? '');
          break;
      }
    }
  }

  Future<void> _sendMessage(
    String raw, {
    String? languageOverride,
    String? englishMeaning,
  }) async {
    final text = raw.trim();
    if (text.isEmpty || _isProcessing) return;

    final String activeLang = languageOverride ?? ref.read(activeLanguageProvider);
    _inputCtrl.clear();
    setState(() {
      _language = activeLang;
      _error = null;
      _messages = [
        ..._messages,
        _ChatMessage(
          id: 'u-${DateTime.now().millisecondsSinceEpoch}',
          role: 'user',
          text: text,
          language: activeLang,
        ),
      ];
    });
    _scrollToBottom();

    // 1. Run local VoiceFlowEngine FIRST (using englishMeaning when spoken in another Indian language!)
    final routingText =
        (englishMeaning != null && activeLang != 'en' && activeLang != 'hi')
            ? englishMeaning
            : text;
    final engineResult = VoiceFlowEngine.processTurn(
      rawInput: routingText,
      session: _flowSession,
    );

    if (engineResult.handled) {
      // Reply in the EXACT language the user spoke / selected!
      final targetReplyLang = activeLang;
      final translatedReply = targetReplyLang == 'en' ||
              (targetReplyLang == 'hi' && engineResult.language == 'hi')
          ? engineResult.reply
          : await ref
              .read(appTranslatorProvider.notifier)
              .translateDirect(engineResult.reply, targetReplyLang);

      if (!mounted) return;
      setState(() {
        _language = targetReplyLang;
        _flowSession = engineResult.session;
        _messages = [
          ..._messages,
          _ChatMessage(
            id: 'a-${DateTime.now().millisecondsSinceEpoch}',
            role: 'assistant',
            text: translatedReply,
            language: targetReplyLang,
          ),
        ];
      });
      _scrollToBottom();

      // Slight delay on multi-action flows after navigation so mounted tab catches commands
      final hasNav =
          engineResult.actions.any((a) => a.kind == VoiceActionKind.navigate);
      final pushesDedicatedEmergency = engineResult.actions.any((a) =>
          a.kind == VoiceActionKind.navigate &&
          (a.route?.startsWith('/emergency') ?? false));
      if (hasNav) {
        final navActions = engineResult.actions
            .where((a) => a.kind == VoiceActionKind.navigate)
            .toList();
        final followUpActions = pushesDedicatedEmergency
            ? engineResult.actions
                .where((a) =>
                    a.kind != VoiceActionKind.navigate &&
                    a.kind != VoiceActionKind.openEmergencyConfirm)
                .toList()
            : engineResult.actions
                .where((a) => a.kind != VoiceActionKind.navigate)
                .toList();
        _dispatchActions(navActions);
        if (followUpActions.isNotEmpty) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            Future.delayed(const Duration(milliseconds: 180), () {
              if (mounted) _dispatchActions(followUpActions);
            });
          });
        }
      } else {
        _dispatchActions(engineResult.actions);
      }

      if (engineResult.shouldClose) {
        await _speak(translatedReply, targetReplyLang, listenAfter: false);
        await Future.delayed(const Duration(milliseconds: 600));
        if (mounted) await _closeWidget();
        return;
      }

      if (engineResult.collapsePanel) {
        if (mounted) {
          setState(() => _isOpen = false);
        }
        await _speak(translatedReply, targetReplyLang, listenAfter: false);
        return;
      }

      await _speak(
        translatedReply,
        targetReplyLang,
        listenAfter: engineResult.keepListening,
      );
      return;
    }

    // 2. Fallback to existing backend assistant (status lookups, general queries)
    setState(() => _isProcessing = true);

    final history = _messages
        .take(_messages.length - 1)
        .toList()
        .reversed
        .take(8)
        .toList()
        .reversed
        .map((m) => {'role': m.role, 'text': m.text})
        .toList();

    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/turn',
        data: {
          'message': text,
          'preferredLanguage': _language,
          'history': history,
          'draft': _draft,
          if (_pendingMissingField != null)
            'pendingMissingField': _pendingMissingField,
        },
      );
      final String replyLang =
          data['language']?.toString().trim().isNotEmpty == true
              ? data['language'].toString().trim()
              : activeLang;
      final reply = data['reply']?.toString() ?? '';
      final missing = (data['missingFields'] as List<dynamic>? ?? []);
      final statusResult = data['grievanceStatusResult'] is Map
          ? Map<String, dynamic>.from(data['grievanceStatusResult'] as Map)
          : null;

      if (!mounted) return;
      setState(() {
        _language = replyLang;
        _draft = data['draft'] is Map
            ? Map<String, dynamic>.from(data['draft'] as Map)
            : {};
        _pendingMissingField =
            missing.isNotEmpty ? missing.first.toString() : null;
        _needsConfirmation = data['needsConfirmation'] == true;
        _confirmationSummary = data['summary']?.toString();
        _messages = [
          ..._messages,
          _ChatMessage(
            id: 'a-${DateTime.now().millisecondsSinceEpoch}',
            role: 'assistant',
            text: reply,
            language: replyLang,
            grievanceResult: statusResult,
          ),
        ];
      });
      _scrollToBottom();
      await _speak(reply, replyLang, listenAfter: false);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isProcessing = false);
    }
  }

  Future<void> _confirmGrievance() async {
    if (_isConfirming) return;
    setState(() {
      _isConfirming = true;
      _error = null;
    });
    try {
      final data = await ref.read(apiClientProvider).post(
        '/api/assistant/confirm',
        data: {
          'draft': {
            'title': _draft['title'],
            'description': _draft['description'],
            'category': _draft['category'],
            'priority': _draft['priority'] ?? 'medium',
            'location': _draft['location'] ?? '',
          },
          'language': _language,
        },
      );
      final g = Map<String, dynamic>.from(data['grievance'] as Map);
      final reply = data['reply']?.toString() ?? '';
      final String lang =
          data['language']?.toString().trim().isNotEmpty == true
              ? data['language'].toString().trim()
              : _language;
      if (!mounted) return;
      setState(() {
        _needsConfirmation = false;
        _confirmationSummary = null;
        _draft = {};
        _pendingMissingField = null;
        _messages = [
          ..._messages,
          _ChatMessage(
            id: 'c-${DateTime.now().millisecondsSinceEpoch}',
            role: 'assistant',
            text: reply,
            language: lang,
            grievanceResult: g,
          ),
        ];
      });
      ref.read(grievanceRefreshTickProvider.notifier).bump();
      _scrollToBottom();
      await _speak(reply, lang, listenAfter: false);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.detailedMessage);
    } finally {
      if (mounted) setState(() => _isConfirming = false);
    }
  }

  void _cancelDraft() {
    setState(() {
      _needsConfirmation = false;
      _confirmationSummary = null;
      _draft = {};
      _pendingMissingField = null;
      _messages = [
        ..._messages,
        _ChatMessage(
          id: 'x-${DateTime.now().millisecondsSinceEpoch}',
          role: 'assistant',
          language: _language,
          text: _language == 'hi'
              ? 'ठीक है, मैंने यह ड्राफ्ट रद्द कर दिया है।'
              : 'Okay, cancelled that draft without submitting.',
        ),
      ];
    });
  }

  void _resetChat() {
    _stopAudio();
    ref.read(voiceNavigationProvider.notifier).clearHighlights();
    setState(() {
      _flowSession = VoiceFlowSession(language: _language);
      _draft = {};
      _pendingMissingField = null;
      _needsConfirmation = false;
      _confirmationSummary = null;
      _error = null;
      _messages = [_welcomeMessage(_language)];
    });
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    ref.listen<String>(activeLanguageProvider, (prev, next) {
      if (prev != next && mounted) {
        setState(() {
          _language = next;
          if (_messages.length == 1 && _messages.first.id == 'welcome') {
            _messages = [_welcomeMessage(next)];
          }
        });
      }
    });

    final appLangMeta = ref.watch(activeLanguageMetaProvider);
    final quickPrompts = _language == 'hi'
        ? const [
            'मुझे पेंशन की समस्या की शिकायत करनी है',
            'मुझे दवाई डिलीवरी चाहिए',
            'डेली वेलनेस चेक-इन',
          ]
        : const [
            'Report a problem for my pension',
            'I need medicine delivery',
            'Daily wellness check-in',
          ];

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        if (_isOpen)
          Container(
            width: MediaQuery.of(context).size.width * 0.9,
            constraints: BoxConstraints(
              maxWidth: 390,
              maxHeight: MediaQuery.of(context).size.height * 0.52,
            ),
            margin: const EdgeInsets.only(bottom: 18),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x2E000000),
                  blurRadius: 20,
                  offset: Offset(0, 8),
                ),
              ],
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                // Header
                Container(
                  color: AppColors.primary,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.auto_awesome, color: Colors.white, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              t('Voice Navigator'),
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 14,
                              ),
                            ),
                            Text(
                              _isListening
                                  ? t('Listening...')
                                  : _isTranscribing
                                      ? t('Transcribing...')
                                      : _flowSession.isInFlow
                                          ? (_flowSession.awaitingConfirmation
                                              ? t('Say "Yes" to submit')
                                              : t('Filling ${_flowSession.expectedField ?? "form"}...'))
                                          : (_isProcessing
                                              ? t('Thinking...')
                                              : appLangMeta.nativeName),
                              style: const TextStyle(
                                color: Colors.white70,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () => showLanguagePickerModal(context, ref),
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.white,
                          minimumSize: const Size(0, 32),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                        ),
                        child: Text(
                          appLangMeta.nativeName,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: () {
                          if (_voiceEnabled) {
                            unawaited(_stopTts());
                          }
                          setState(() => _voiceEnabled = !_voiceEnabled);
                        },
                        color: Colors.white,
                        iconSize: 19,
                        icon: Icon(
                          _voiceEnabled ? Icons.volume_up : Icons.volume_off,
                        ),
                      ),
                      IconButton(
                        onPressed: _resetChat,
                        color: Colors.white,
                        iconSize: 19,
                        icon: const Icon(Icons.refresh),
                      ),
                      IconButton(
                        tooltip: 'Close',
                        onPressed: _closeWidget,
                        color: Colors.white,
                        iconSize: 20,
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                ),

                // Messages
                Flexible(
                  child: ListView(
                    controller: _scrollCtrl,
                    padding: const EdgeInsets.all(12),
                    shrinkWrap: true,
                    children: [
                      ..._messages.map((m) {
                        final isUser = m.role == 'user';
                        return Align(
                          alignment: isUser
                              ? Alignment.centerRight
                              : Alignment.centerLeft,
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 10,
                            ),
                            constraints: const BoxConstraints(maxWidth: 300),
                            decoration: BoxDecoration(
                              color: isUser
                                  ? AppColors.primary
                                  : AppColors.surfaceMuted,
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  m.text,
                                  style: TextStyle(
                                    color: isUser
                                        ? Colors.white
                                        : AppColors.textPrimary,
                                    fontSize: 14,
                                  ),
                                ),
                                if (m.grievanceResult != null) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    '${m.grievanceResult!['trackingId']} · ${AppConstants.grievanceStatusLabels[m.grievanceResult!['status']] ?? m.grievanceResult!['status']}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                ],
                                if (!isUser) ...[
                                  const SizedBox(height: 4),
                                  GestureDetector(
                                    onTap: () => _speak(
                                      m.text,
                                      m.language,
                                      listenAfter: false,
                                    ),
                                    child: Text(
                                      '${t('Listen')} 🔊',
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        color: AppColors.primary,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        );
                      }),
                      if (_messages.length == 1 && !_needsConfirmation)
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: quickPrompts
                              .map(
                                (p) => ActionChip(
                                  label: Text(
                                    t(p),
                                    style: const TextStyle(fontSize: 12),
                                  ),
                                  onPressed: _isProcessing
                                      ? null
                                      : () => _sendMessage(p),
                                ),
                              )
                              .toList(),
                        ),
                      if (_isListening || _isTranscribing)
                        Container(
                          margin: const EdgeInsets.only(top: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.primarySoft,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            children: [
                              if (_isTranscribing)
                                const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: AppColors.primary,
                                  ),
                                )
                              else
                                const Icon(
                                  Icons.graphic_eq,
                                  size: 18,
                                  color: AppColors.primary,
                                ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  _isTranscribing
                                      ? t('Transcribing with AI...')
                                      : t('Listening... tap stop button when done'),
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    color: AppColors.primary,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      if (_needsConfirmation)
                        Container(
                          margin: const EdgeInsets.only(top: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.primarySoft,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: AppColors.primary,
                              width: 1.5,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _language == 'hi'
                                    ? 'शिकायत दर्ज करने की पुष्टि करें'
                                    : 'Confirm Grievance Before Submitting',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13,
                                ),
                              ),
                              if (_confirmationSummary != null)
                                Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text(
                                    _confirmationSummary!,
                                    style: const TextStyle(fontSize: 12),
                                  ),
                                ),
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  ElevatedButton(
                                    onPressed:
                                        _isConfirming ? null : _confirmGrievance,
                                    style: ElevatedButton.styleFrom(
                                      minimumSize: const Size(0, 38),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                      ),
                                    ),
                                    child: Text(
                                      _isConfirming ? 'Saving...' : 'Confirm',
                                      style: const TextStyle(fontSize: 13),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  OutlinedButton(
                                    onPressed:
                                        _isConfirming ? null : _cancelDraft,
                                    style: OutlinedButton.styleFrom(
                                      minimumSize: const Size(0, 38),
                                    ),
                                    child: const Text(
                                      'Cancel',
                                      style: TextStyle(fontSize: 13),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      if (_error != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(
                            _error!,
                            style: const TextStyle(
                              color: AppColors.destructive,
                              fontSize: 12.5,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                // Input row
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: const BoxDecoration(
                    color: AppColors.surface,
                    border: Border(top: BorderSide(color: AppColors.border)),
                  ),
                  child: Row(
                    children: [
                      IconButton.filled(
                        onPressed: _isProcessing || _isTranscribing
                            ? null
                            : () => _isListening
                                ? _stopListeningAndTranscribe()
                                : _startListening(),
                        style: IconButton.styleFrom(
                          backgroundColor: _isListening
                              ? AppColors.destructive
                              : AppColors.primarySoft,
                          foregroundColor: _isListening
                              ? Colors.white
                              : AppColors.primary,
                        ),
                        tooltip: _isListening
                            ? 'Stop & Send'
                            : 'Tap to Speak',
                        icon: Icon(_isListening ? Icons.stop : Icons.mic),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: TextField(
                          controller: _inputCtrl,
                          decoration: InputDecoration(
                            hintText: t('Type or tap mic...'),
                            contentPadding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 10,
                            ),
                            isDense: true,
                          ),
                          onSubmitted: _sendMessage,
                        ),
                      ),
                      const SizedBox(width: 6),
                      IconButton.filled(
                        onPressed: _isProcessing
                            ? null
                            : () => _sendMessage(_inputCtrl.text),
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: Colors.white,
                        ),
                        icon: const Icon(Icons.send, size: 18),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

        // Floating Mic Toggle Button
        FloatingActionButton(
          heroTag: 'voice-assistant-fab',
          onPressed: _toggleFloatingMic,
          tooltip: _isOpen ? 'Close Voice Assistant' : 'Tap to Speak',
          backgroundColor:
              _isListening ? AppColors.destructive : AppColors.primary,
          foregroundColor: Colors.white,
          shape: const CircleBorder(),
          child: Icon(
            _isOpen && _isListening ? Icons.mic_off : Icons.mic,
            size: 28,
          ),
        ),
      ],
    );
  }
}
