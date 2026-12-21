import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;

import '../../core/constants/app_constants.dart';
import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../auth/auth_controller.dart';
import '../grievances/grievances_screen.dart';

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
  final stt.SpeechToText _speech = stt.SpeechToText();
  final FlutterTts _tts = FlutterTts();
  final TextEditingController _inputCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  bool _isOpen = false;
  bool _speechReady = false;
  bool _isListening = false;
  bool _voiceEnabled = true;
  bool _isProcessing = false;
  bool _isConfirming = false;
  bool _abortedManually = false;

  late String _language;
  String _interimText = '';
  String? _error;

  late List<_ChatMessage> _messages;
  Map<String, dynamic> _draft = {};
  String? _pendingMissingField;
  bool _needsConfirmation = false;
  String? _confirmationSummary;

  @override
  void initState() {
    super.initState();
    final pref = ref.read(authControllerProvider).user?.preferredLanguage;
    _language = pref == 'hi' ? 'hi' : 'en';
    _messages = [_welcomeMessage(_language)];
    _initAudio();
  }

  Future<void> _initAudio() async {
    try {
      await _tts.setSpeechRate(0.47);
      final available = await _speech.initialize(
        onStatus: (status) {
          if (!mounted) return;
          if (status == 'done' || status == 'notListening') {
            setState(() => _isListening = false);
          }
        },
        onError: (_) {
          if (!mounted) return;
          setState(() {
            _isListening = false;
            if (!_abortedManually) {
              _error = _language == 'hi'
                  ? 'माइक में समस्या आई। दोबारा बोलें या नीचे लिखें।'
                  : 'Microphone error. Try again or type below.';
            }
          });
        },
      );
      if (mounted) setState(() => _speechReady = available);
    } catch (_) {
      if (mounted) setState(() => _speechReady = false);
    }
  }

  @override
  void dispose() {
    _speech.cancel();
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
          ? 'नमस्ते! मैं आपका adultHOOD वॉइस सहायक हूँ। बोलकर या लिखकर शिकायत दर्ज करें या स्थिति पूछें।'
          : 'Hello! I am your adultHOOD Voice Assistant. Speak or type to file a grievance or check tracking status.',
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

  Future<void> _speak(String text, String lang) async {
    if (!_voiceEnabled) return;
    try {
      await _tts.stop();
      await _tts.setLanguage(lang == 'hi' ? 'hi-IN' : 'en-IN');
      await _tts.speak(text);
    } catch (_) {}
  }

  Future<void> _stopAudio() async {
    _abortedManually = true;
    try {
      await _speech.cancel();
      await _tts.stop();
    } catch (_) {}
    if (mounted) {
      setState(() {
        _isListening = false;
        _interimText = '';
      });
    }
  }

  Future<void> _closeWidget() async {
    await _stopAudio();
    if (mounted) setState(() => _isOpen = false);
  }

  Future<void> _startListening() async {
    setState(() {
      _error = null;
      _interimText = '';
    });
    _abortedManually = false;
    await _tts.stop();

    if (!_speechReady) {
      final ok = await _speech.initialize();
      if (!mounted) return;
      _speechReady = ok;
      if (!ok) {
        setState(() {
          _error = _language == 'hi'
              ? 'इस फ़ोन में वॉइस पहचान उपलब्ध नहीं है। कृपया टाइप करें।'
              : 'Speech recognition unavailable. Please type your message below.';
        });
        return;
      }
    }

    try {
      setState(() => _isListening = true);
      await _speech.listen(
        listenOptions: stt.SpeechListenOptions(
          localeId: _language == 'hi' ? 'hi_IN' : 'en_IN',
          partialResults: true,
          listenMode: stt.ListenMode.dictation,
        ),
        onResult: (result) {
          if (!mounted || _abortedManually) return;
          setState(() => _interimText = result.recognizedWords);
          if (result.finalResult &&
              result.recognizedWords.trim().isNotEmpty) {
            setState(() => _isListening = false);
            _sendMessage(result.recognizedWords);
          }
        },
      );
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isListening = false;
        _error = 'Could not start microphone. Please type below.';
      });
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

  Future<void> _sendMessage(String raw) async {
    final text = raw.trim();
    if (text.isEmpty || _isProcessing) return;

    _inputCtrl.clear();
    setState(() {
      _error = null;
      _interimText = '';
      _isProcessing = true;
      _messages = [
        ..._messages,
        _ChatMessage(
          id: 'u-${DateTime.now().millisecondsSinceEpoch}',
          role: 'user',
          text: text,
          language: _language,
        ),
      ];
    });
    _scrollToBottom();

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
      final replyLang = data['language']?.toString() == 'hi' ? 'hi' : 'en';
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
      await _speak(reply, replyLang);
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
      final lang = data['language']?.toString() == 'hi' ? 'hi' : 'en';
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
      await _speak(reply, lang);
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
    setState(() {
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
    final quickPrompts = _language == 'hi'
        ? const [
            'आप क्या मदद कर सकते हैं?',
            'सेक्टर 14 में दवाई डिलीवरी चाहिए',
            'मेरी शिकायत की स्थिति बताओ',
          ]
        : const [
            'What help can you give?',
            'Medicine delivery in Sector 14',
            'Check my latest grievance status',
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
              maxHeight: MediaQuery.of(context).size.height * 0.62,
            ),
            margin: const EdgeInsets.only(bottom: 12),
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
                              _language == 'hi'
                                  ? 'AI वॉइस सहायक'
                                  : 'AI Voice Assistant',
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 14,
                              ),
                            ),
                            Text(
                              _isListening
                                  ? (_language == 'hi'
                                      ? 'सुन रहा हूँ...'
                                      : 'Listening...')
                                  : (_isProcessing
                                      ? 'Thinking...'
                                      : 'EN / हिन्दी'),
                              style: const TextStyle(
                                color: Colors.white70,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () => setState(
                          () => _language = _language == 'en' ? 'hi' : 'en',
                        ),
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.white,
                          minimumSize: const Size(0, 32),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                        ),
                        child: Text(
                          _language == 'en' ? 'हिं' : 'EN',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      IconButton(
                        onPressed: () {
                          if (_voiceEnabled) _tts.stop();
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
                                    onTap: () => _speak(m.text, m.language),
                                    child: Text(
                                      m.language == 'hi' ? 'सुनें 🔊' : 'Listen 🔊',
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
                                    p,
                                    style: const TextStyle(fontSize: 12),
                                  ),
                                  onPressed:
                                      _isProcessing ? null : () => _sendMessage(p),
                                ),
                              )
                              .toList(),
                        ),
                      if (_isListening || _interimText.isNotEmpty)
                        Container(
                          margin: const EdgeInsets.only(top: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.primarySoft,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            _interimText.isEmpty
                                ? (_language == 'hi'
                                    ? 'सुन रहा हूँ... स्पष्ट बोलें'
                                    : 'Listening... speak clearly')
                                : _interimText,
                            style: const TextStyle(
                              fontSize: 13.5,
                              color: AppColors.primary,
                              fontWeight: FontWeight.w500,
                            ),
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
                              const SizedBox(height: 6),
                              Text('Title: ${_draft['title'] ?? '-'}',
                                  style: const TextStyle(fontSize: 12.5)),
                              Text(
                                'Category: ${AppConstants.grievanceCategoryLabels[_draft['category']] ?? _draft['category']}',
                                style: const TextStyle(fontSize: 12.5),
                              ),
                              Text(
                                'Location: ${_draft['location'] ?? 'Not specified'}',
                                style: const TextStyle(fontSize: 12.5),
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
                        onPressed: _isProcessing
                            ? null
                            : () => _isListening
                                ? _speech.stop()
                                : _startListening(),
                        style: IconButton.styleFrom(
                          backgroundColor: _isListening
                              ? AppColors.destructive
                              : AppColors.primarySoft,
                          foregroundColor: _isListening
                              ? Colors.white
                              : AppColors.primary,
                        ),
                        icon: Icon(_isListening ? Icons.mic_off : Icons.mic),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: TextField(
                          controller: _inputCtrl,
                          decoration: InputDecoration(
                            hintText: _language == 'hi'
                                ? 'यहाँ लिखें या बोलें...'
                                : 'Type or tap mic...',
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
          child: Icon(_isOpen && _isListening ? Icons.mic_off : Icons.mic, size: 28),
        ),
      ],
    );
  }
}
