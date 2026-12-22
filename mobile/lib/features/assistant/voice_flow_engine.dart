import 'voice_navigation_controller.dart';

enum VoiceActionKind {
  navigate,
  fillField,
  focusField,
  highlightSubmit,
  submitForm,
  openEmergencyConfirm,
  searchWelfare,
}

class VoiceEngineAction {
  const VoiceEngineAction({
    required this.kind,
    this.form,
    this.field,
    this.value,
    this.mainTab,
    this.healthSubTab,
    this.helpSubTab,
    this.route,
  });

  final VoiceActionKind kind;
  final VoiceFormId? form;
  final String? field;
  final Object? value;
  final int? mainTab;
  final int? healthSubTab;
  final int? helpSubTab;
  final String? route;
}

class VoiceFlowSession {
  const VoiceFlowSession({
    this.activeForm,
    this.expectedField,
    this.awaitingConfirmation = false,
    this.values = const {},
    this.language = 'en',
  });

  final VoiceFormId? activeForm;
  final String? expectedField;
  final bool awaitingConfirmation;
  final Map<String, Object> values;
  final String language;

  bool get isInFlow => activeForm != null;

  VoiceFlowSession copyWith({
    VoiceFormId? activeForm,
    bool clearForm = false,
    String? expectedField,
    bool clearField = false,
    bool? awaitingConfirmation,
    Map<String, Object>? values,
    String? language,
  }) {
    return VoiceFlowSession(
      activeForm: clearForm ? null : (activeForm ?? this.activeForm),
      expectedField:
          (clearForm || clearField) ? null : (expectedField ?? this.expectedField),
      awaitingConfirmation: clearForm
          ? false
          : (awaitingConfirmation ?? this.awaitingConfirmation),
      values: clearForm ? const {} : (values ?? this.values),
      language: language ?? this.language,
    );
  }
}

class VoiceEngineResult {
  const VoiceEngineResult({
    required this.handled,
    required this.reply,
    required this.language,
    required this.session,
    this.actions = const [],
    this.keepListening = false,
    this.shouldClose = false,
    this.collapsePanel = false,
  });

  final bool handled;
  final String reply;
  final String language;
  final VoiceFlowSession session;
  final List<VoiceEngineAction> actions;
  final bool keepListening;
  final bool shouldClose;
  final bool collapsePanel;
}

class _FieldSpec {
  const _FieldSpec({
    required this.name,
    required this.promptEn,
    required this.promptHi,
    this.minLength = 0,
    this.optional = false,
    this.isBool = false,
    this.isPhone = false,
    this.enumMatcher,
  });

  final String name;
  final String promptEn;
  final String promptHi;
  final int minLength;
  final bool optional;
  final bool isBool;
  final bool isPhone;
  final String? Function(String lower)? enumMatcher;
}

/// Pure-Dart bilingual (EN / Hindi Devanagari / Hinglish) guided navigation
/// and slot-filling engine. Works 100% locally with zero LLM API key.
class VoiceFlowEngine {
  const VoiceFlowEngine._();

  static String _detectLanguage(String text, String fallback) {
    if (RegExp(r'[\u0900-\u097F]').hasMatch(text)) return 'hi';
    final lower = text.toLowerCase();
    const hinglishHints = [
      'mujhe',
      'meri',
      'mera',
      'mere',
      'shikayat',
      'karna',
      'karni',
      'karo',
      'chahiye',
      'dawai',
      'dawa',
      'madad',
      'sahayata',
      'haan',
      'nahi',
      'nahin',
      'bhej',
      'radd',
      'ruko',
      'badlo',
      'tabiyat',
      'yojana',
      'sarkari',
      'bukhar',
      'khansi',
      'dard',
      'dikkat',
      'pareshani',
      'pareshaani',
      'takleef',
      'pehchan',
      'pechan',
      'chori',
      'dhokha',
      'thagi',
      'dhamki',
      'samasya',
      'aspatal',
      'sabzi',
      'bazar',
      'gaadi',
      'akela',
      'safai',
      'khana',
      'wapas',
      'bijli',
      'pani',
      'khoon',
      'behosh',
      'saans',
      'chot',
    ];
    for (final w in hinglishHints) {
      if (RegExp('\\b$w\\b').hasMatch(lower)) return 'hi';
    }
    return fallback;
  }

  static bool _matchesAny(String lower, List<String> terms) {
    for (final t in terms) {
      if (lower.contains(t)) return true;
    }
    return false;
  }

  static bool _isYes(String lower) {
    return _matchesAny(lower, [
      'yes',
      'yeah',
      'yep',
      'sure',
      'submit',
      'sabmit',
      'confirm',
      'go ahead',
      'go for it',
      'send it',
      'send now',
      'save it',
      'save now',
      'ok submit',
      'okay',
      'bilkul',
      'haan',
      'han',
      'ha ',
      'ji ',
      'kar do',
      'kardo',
      'kar dijiye',
      'bhej do',
      'bhejdo',
      'bhej dijiye',
      'jama kar',
      'theek hai',
      'sahi hai',
      'हाँ',
      'हां',
      'जी हाँ',
      'हाजी',
      'यस',
      'ओके',
      'सबमिट',
      'कन्फर्म',
      'बिल्कुल',
      'जी',
      'कर दो',
      'कर दीजिए',
      'भेज दो',
      'भेजिए',
      'भेजिये',
      'जमा',
      'ठीक है',
      'सही है',
    ]) || lower == 'ha' || lower == 'ji' || lower == 'ok' || lower == 'done';
  }

  static bool _isNo(String lower) {
    return _matchesAny(lower, [
      'no ',
      'nope',
      'cancel',
      'discard',
      "don't",
      'dont',
      'not now',
      'no thanks',
      'nahi',
      'nahin',
      'mat karo',
      'rehne do',
      'radd',
      'नहीं',
      'नो',
      'अभी नहीं',
      'मत करो',
      'रहने दो',
      'कैंसिल',
      'छोड़िये',
      'रद्द',
    ]) || lower == 'no';
  }

  static bool _isStop(String lower) {
    return _matchesAny(lower, [
      'stop listening',
      'close assistant',
      'close chat',
      'turn off',
      'shut down',
      'mic off',
      'band karo',
      'bas karo',
      'ruko',
      'chup',
      'बंद करो',
      'स्टॉप',
      'क्लोज',
      'बस करो',
      'चुप हो',
      'शांत',
      'रुको',
      'अलविदा',
      'exit',
      'quit',
      'goodbye',
      'bye',
    ]) || lower == 'stop' || lower == 'close' || lower == 'band';
  }

  static bool _isSkip(String lower) {
    return _matchesAny(lower, [
      'skip',
      'leave it',
      'next field',
      'not needed',
      'no address',
      'none',
      'nothing',
      'no preference',
      'chhod do',
      'chhodo',
      'aage badho',
      'koi nahi',
      'छोड़ दो',
      'स्किप',
      'नेक्स्ट',
      'छोड़ो',
      'आगे बढ़ो',
      'अगला',
      'पता नहीं',
      'जरूरत नहीं',
    ]) || lower == 'next' || lower == 'aage';
  }

  static String? _extractLocationFromSentence(String raw) {
    final enMatch = RegExp(
      r'\b(?:in|at|near|from)\s+([A-Za-z0-9][A-Za-z0-9\s,.-]{1,50}?)(?=\s+(?:help|please|urgent|now|and|because|since|for|i|my)\b|[,.!?]|$)',
      caseSensitive: false,
    ).firstMatch(raw);
    if (enMatch != null) {
      final candidate = (enMatch.group(1) ?? '').trim();
      const vague = {
        'home',
        'my home',
        'house',
        'my house',
        'here',
        'there',
        'pain',
        'trouble',
        'danger',
        'hospital',
        'time',
      };
      if (candidate.length >= 2 && !vague.contains(candidate.toLowerCase())) {
        return candidate;
      }
    }
    final hiMatch = RegExp(
      r'([^\s,।]+(?:\s+[^\s,।]+){0,3})\s+(?:में|से|के पास|इलाके)\b',
    ).firstMatch(raw);
    if (hiMatch != null) {
      final candidate = (hiMatch.group(1) ?? '').trim();
      const hiVague = {'सीने', 'छाती', 'पेट', 'सिर', 'हाथ', 'पैर', 'गले', 'कमर', 'दिल', 'सांस', 'घर', 'खतरे'};
      if (candidate.length >= 2 && !hiVague.contains(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  static String? _matchGrievanceCategory(String lower) {
    if (_matchesAny(lower, ['pension', 'पेंशन', 'benefit', 'pf', 'allowance', 'vriddha', 'वृद्धावस्था', 'विधवा', 'ration', 'राशन', 'सब्सिडी', 'subsidy'])) {
      return 'pension_benefits';
    }
    if (_matchesAny(lower, ['water', 'electric', 'power', 'bill', 'utility', 'light', 'drain', 'street light', 'bijli', 'pani', 'बिजली', 'पानी', 'नाली', 'लाइट', 'बिल', 'स्ट्रीट लाइट', 'नल'])) {
      return 'utilities';
    }
    if (_matchesAny(lower, ['hospital', 'doctor', 'medicine', 'medical', 'health', 'dawai', 'dawa', 'दवाई', 'दवा', 'मेडिकल', 'चिकित्सा', 'इलाज', 'अस्पताल', 'डॉक्टर', 'स्वास्थ्य'])) {
      return 'healthcare';
    }
    if (_matchesAny(lower, ['house', 'housing', 'roof', 'home', 'rent', 'safety', 'repair', 'leak', 'घर', 'मकान', 'छत', 'किराया', 'मरम्मत'])) {
      return 'housing_safety';
    }
    if (_matchesAny(lower, ['legal', 'court', 'document', 'lawyer', 'id', 'aadhaar', 'certificate', 'कानूनी', 'वकील', 'कोर्ट', 'कागज़', 'दस्तावेज', 'आधार', 'प्रमाणपत्र'])) {
      return 'legal_aid';
    }
    if (_matchesAny(lower, ['bus', 'transport', 'auto', 'cab', 'train', 'travel', 'road', 'यातायात', 'बस', 'ऑटो', 'ट्रेन', 'सड़क', 'रास्ता'])) {
      return 'transport';
    }
    if (_matchesAny(lower, ['abuse', 'neglect', 'harass', 'beat', 'threat', 'मारपीट', 'दुर्व्यवहार', 'धमकी', 'उपेक्षा', 'परेशान'])) {
      return 'abuse_neglect';
    }
    return null;
  }

  static String? _matchHealthcareKind(String lower) {
    if (_matchesAny(lower, ['medicine', 'medicines', 'meds', 'pharmacy', 'tablet', 'tablets', 'pill', 'pills', 'refill', 'prescription', 'dawai', 'dawa', 'goli', 'दवाई', 'दवाइयाँ', 'दवा', 'गोली', 'पर्चा', 'फार्मेसी'])) {
      return 'medicine_delivery';
    }
    if (_matchesAny(lower, ['home care', 'home visit', 'home nurse', 'nurse', 'caregiver', 'ghar par', 'घर पर', 'नर्स'])) {
      return 'home_healthcare';
    }
    if (_matchesAny(lower, ['consult', 'checkup', 'check-up', 'advice', 'fever', 'cough', 'cold', 'sugar', 'bp', 'blood pressure', 'blood test', 'bukhar', 'khansi', 'सलाह', 'परामर्श', 'जांच', 'चेकअप', 'बुखार', 'खांसी', 'जुकाम', 'शुगर', 'बीपी'])) {
      return 'doctor_consultation';
    }
    if (_matchesAny(lower, ['appointment', 'opd', 'doctor', 'hospital', 'clinic', 'medical', 'डॉक्टर', 'अस्पताल', 'क्लिनिक', 'अपॉइंटमेंट', 'ओपीडी', 'मेडिकल', 'चिकित्सा', 'इलाज'])) {
      return 'appointment_assistance';
    }
    return null;
  }

  static String? _matchServiceType(String lower) {
    if (_matchesAny(lower, ['grocery', 'groceries', 'ration', 'vegetable', 'vegetables', 'fruit', 'fruits', 'milk', 'market', 'shopping', 'sabzi', 'bazar', 'किराना', 'राशन', 'सब्जी', 'फल', 'दूध', 'बाज़ार', 'बाजार', 'सामान'])) {
      return 'grocery_assistance';
    }
    if (_matchesAny(lower, ['transport', 'ride', 'cab', 'taxi', 'auto', 'car', 'pickup', 'drop me', 'gaadi', 'गाड़ी', 'टैक्सी', 'कैब', 'ऑटो', 'सवारी', 'यातायात', 'छोड़ आओ'])) {
      return 'transportation_assistance';
    }
    if (_matchesAny(lower, ['hospital visit', 'clinic visit', 'doctor visit', 'escort', 'accompany', 'अस्पताल ले चल', 'ले चलो', 'डॉक्टर के पास ले'])) {
      return 'hospital_visits';
    }
    if (_matchesAny(lower, ['companion', 'talk', 'visit me', 'lonely', 'alone', 'walk with', 'akela', 'साथ', 'अकेला', 'अकेली', 'बात करनी', 'घूमने'])) {
      return 'companionship';
    }
    if (_matchesAny(lower, ['clean', 'cleaning', 'household', 'repair', 'home help', 'maid', 'cook', 'plumber', 'electrician', 'safai', 'khana', 'घर का काम', 'घरेलू मदद', 'सफाई', 'खाना', 'प्लंबर', 'इलेक्ट्रीशियन', 'काम वाली'])) {
      return 'home_assistance';
    }
    return null;
  }

  static String? _matchSafetyCategory(String lower) {
    if (_matchesAny(lower, ['fraud', 'scam', 'cheat', 'money', 'bank', 'otp', 'cyber', 'fake call', 'phishing', 'blackmail', 'dhokha', 'thagi', 'धोखा', 'ठगी', 'फ्रॉड', 'फर्जी', 'ओटीपी', 'बैंक', 'पैसे कट', 'पैसे ले लिए', 'ब्लैकमेल'])) {
      return 'financial_fraud';
    }
    if (_matchesAny(lower, ['physical', 'hit', 'beat', 'hurt', 'slap', 'assault', 'marpit', 'मारपीट', 'मार रहा', 'मारा', 'पीटा'])) {
      return 'physical_abuse';
    }
    if (_matchesAny(lower, ['emotional', 'shout', 'threat', 'insult', 'harass', 'dhamki', 'धमकी', 'गाली', 'चिल्ला', 'बेइज्जती'])) {
      return 'emotional_abuse';
    }
    if (_matchesAny(lower, ['neglect', 'abandon', 'left alone', 'no food', 'उपेक्षा', 'छोड़ दिया', 'खाना नहीं दे'])) {
      return 'neglect_abandonment';
    }
    if (_matchesAny(lower, ['suspicious', 'stranger', 'theft', 'stolen', 'thief', 'chori', 'संदिग्ध', 'अजनबी', 'चोरी', 'चोर'])) {
      return 'suspicious_activity';
    }
    return null;
  }

  static String? _matchMood(String lower) {
    if (_matchesAny(lower, ['good', 'great', 'fine', 'well', 'happy', 'acha', 'achha', 'theek', 'badhiya', 'अच्छा', 'बढ़िया', 'ठीक', 'खुश', 'स्वस्थ'])) {
      return 'good';
    }
    if (_matchesAny(lower, ['okay', 'ok', 'normal', 'so so', 'average', 'chal raha', 'सामान्य', 'ठीक-ठाक', 'चल रहा'])) {
      return 'okay';
    }
    if (_matchesAny(lower, ['unwell', 'bad', 'sick', 'pain', 'dizzy', 'fever', 'weak', 'bimar', 'dard', 'bukhar', 'बीमार', 'दर्द', 'बुखार', 'कमजोरी', 'चक्कर', 'तबीयत खराब'])) {
      return 'unwell';
    }
    return null;
  }

  static String? _matchMedicines(String lower) {
    if (_matchesAny(lower, ['not applicable', 'no medicine', 'none', 'na', 'लागू नहीं', 'कोई दवाई नहीं', 'दवाई नहीं है'])) {
      return 'not_applicable';
    }
    if (_matchesAny(lower, ['not yet', 'not taken', 'missed', 'forgot', 'abhi nahi', 'bhool gaya', 'bhool gayi', 'नहीं ली', 'भूल गया', 'भूल गई', 'अभी नहीं', 'nahi', 'नहीं', 'no'])) {
      return 'no';
    }
    if (_matchesAny(lower, ['yes', 'taken', 'already taken', 'done', 'haan', 'kha li', 'le li', 'li ', 'हाँ', 'ली', 'खा ली', 'ले ली'])) {
      return 'yes';
    }
    return null;
  }

  static String? _matchEmergencyTypeExplicit(String lower) {
    if (_matchesAny(lower, ['fall', 'fell', 'slip', 'slipped', 'injury', 'hurt', 'fracture', 'gir gaya', 'gir gayi', 'chot', 'गिर', 'फिसल', 'चोट'])) {
      return 'fall_injury';
    }
    if (_matchesAny(lower, ['medical', 'heart', 'chest', 'breath', 'stroke', 'unconscious', 'bleeding', 'choking', 'ambulance', 'sick', 'dizzy', 'pain', 'attack', 'khoon', 'behosh', 'saans', 'तबीयत', 'दर्द', 'हार्ट', 'अटैक', 'दिल का दौरा', 'सीने में', 'सांस', 'खून', 'बेहोश', 'एम्बुलेंस'])) {
      return 'medical_assistance';
    }
    if (_matchesAny(lower, ['safety', 'intruder', 'danger', 'thief', 'burglar', 'robber', 'threat', 'attacked', 'khatra', 'खतरा', 'चोर', 'घुस गया', 'हमला'])) {
      return 'safety_concern';
    }
    if (_matchesAny(lower, ['fire', 'gas', 'shock', 'leak', 'burn', 'short circuit', 'aag', 'आग', 'गैस', 'लीक', 'झटका', 'जल गया'])) {
      return 'utility_hazard';
    }
    return null;
  }

  static String? _matchEmergencyType(String lower) {
    final explicit = _matchEmergencyTypeExplicit(lower);
    if (explicit != null) return explicit;
    if (_matchesAny(lower, ['urgent', 'help', 'other', 'sos', 'emergency', 'आपातकाल', 'बचाओ', 'बचाइए', 'इमरजेंसी', 'एसओएस'])) {
      return 'urgent_help';
    }
    return null;
  }

  static List<_FieldSpec> _fieldsForForm(
    VoiceFormId form,
    Map<String, Object> currentValues,
  ) {
    switch (form) {
      case VoiceFormId.grievance:
        return const [
          _FieldSpec(
            name: 'title',
            minLength: 5,
            promptEn: 'What is the short title of your problem?',
            promptHi: 'अपनी समस्या का छोटा शीर्षक बताइए।',
          ),
          _FieldSpec(
            name: 'description',
            minLength: 10,
            promptEn: 'Please describe the problem in a sentence.',
            promptHi: 'कृपया समस्या के बारे में थोड़ा विस्तार से बताइए।',
          ),
          _FieldSpec(
            name: 'location',
            optional: true,
            promptEn: 'Which area or location is this for? Or say skip.',
            promptHi: 'यह किस क्षेत्र या पते के लिए है? या छोड़ दो कहें।',
          ),
        ];
      case VoiceFormId.healthcare:
        final isMed = currentValues['requestKind'] == 'medicine_delivery';
        return [
          const _FieldSpec(
            name: 'title',
            minLength: 4,
            promptEn: 'What is the short summary for your healthcare request?',
            promptHi: 'अपने स्वास्थ्य अनुरोध का छोटा शीर्षक बताइए।',
          ),
          const _FieldSpec(
            name: 'description',
            minLength: 8,
            promptEn: 'Please share clear details of what you need.',
            promptHi: 'कृपया अपनी ज़रूरत का विवरण थोड़ा स्पष्ट बताइए।',
          ),
          if (isMed)
            const _FieldSpec(
              name: 'medicineNames',
              minLength: 2,
              promptEn: 'Which medicines do you need?',
              promptHi: 'आपको कौन सी दवाइयाँ चाहिए?',
            ),
          const _FieldSpec(
            name: 'address',
            minLength: 5,
            promptEn: 'What is your visit or delivery address?',
            promptHi: 'आपका पता क्या है?',
          ),
          const _FieldSpec(
            name: 'phone',
            isPhone: true,
            promptEn: 'What is your contact phone number?',
            promptHi: 'आपका फ़ोन नंबर बताइए।',
          ),
          const _FieldSpec(
            name: 'preferredDateTime',
            optional: true,
            promptEn: 'What date or time do you prefer? Or say skip.',
            promptHi: 'कौन सा दिन या समय ठीक रहेगा? या छोड़ दो कहें।',
          ),
        ];
      case VoiceFormId.service:
        return const [
          _FieldSpec(
            name: 'title',
            minLength: 5,
            promptEn: 'What assistance do you need in short?',
            promptHi: 'आपको किस मदद की ज़रूरत है?',
          ),
          _FieldSpec(
            name: 'description',
            minLength: 10,
            promptEn: 'Please describe the help needed in a sentence.',
            promptHi: 'कृपया मदद का विवरण थोड़ा विस्तार से बताइए।',
          ),
          _FieldSpec(
            name: 'location',
            minLength: 2,
            promptEn: 'Which locality or address should the helper come to?',
            promptHi: 'सहायक को किस पते या क्षेत्र में आना है?',
          ),
          _FieldSpec(
            name: 'preferredSchedule',
            optional: true,
            promptEn: 'When would you like this help? Or say skip.',
            promptHi: 'यह मदद कब चाहिए? या छोड़ दो कहें।',
          ),
        ];
      case VoiceFormId.wellness:
        return [
          _FieldSpec(
            name: 'mood',
            promptEn: 'How are you feeling today — good, okay, or unwell?',
            promptHi: 'आज आप कैसा महसूस कर रहे हैं — अच्छा, ठीक, या बीमार?',
            enumMatcher: _matchMood,
          ),
          _FieldSpec(
            name: 'medicinesTaken',
            promptEn: 'Have you taken your medicines today — yes, no, or not applicable?',
            promptHi: 'क्या आपने आज अपनी दवाइयाँ ले लीं — हाँ, नहीं, या लागू नहीं?',
            enumMatcher: _matchMedicines,
          ),
          const _FieldSpec(
            name: 'needsAssistance',
            isBool: true,
            promptEn: 'Do you need any assistance today? Say yes or no.',
            promptHi: 'क्या आज आपको किसी सहायता की ज़रूरत है? हाँ या नहीं कहें।',
          ),
          const _FieldSpec(
            name: 'wantsContact',
            isBool: true,
            promptEn: 'Would you like a coordinator to call you? Say yes or no.',
            promptHi: 'क्या आप चाहते हैं कि सहायक आपको कॉल करें? हाँ या नहीं कहें।',
          ),
        ];
      case VoiceFormId.safetyReport:
        return const [
          _FieldSpec(
            name: 'subject',
            minLength: 5,
            promptEn: 'What is the short subject of your safety report?',
            promptHi: 'अपनी सुरक्षा रिपोर्ट का विषय बताइए।',
          ),
          _FieldSpec(
            name: 'description',
            minLength: 10,
            promptEn: 'Please tell me what happened.',
            promptHi: 'कृपया बताइए कि क्या हुआ था।',
          ),
          _FieldSpec(
            name: 'incidentLocation',
            optional: true,
            promptEn: 'Where did this happen? Or say skip.',
            promptHi: 'यह कहाँ हुआ था? या छोड़ दो कहें।',
          ),
        ];
      case VoiceFormId.emergency:
        return [
          _FieldSpec(
            name: 'emergencyType',
            promptEn:
                'What kind of emergency is this — medical, fall or injury, safety concern, utility hazard, or urgent help?',
            promptHi:
                'यह किस तरह की आपात स्थिति है — मेडिकल, गिरना या चोट, सुरक्षा खतरा, आग/गैस, या तुरंत मदद?',
            enumMatcher: _matchEmergencyType,
          ),
          const _FieldSpec(
            name: 'description',
            optional: true,
            promptEn: 'What happened? Tell me briefly, or say skip.',
            promptHi: 'क्या हुआ था? संक्षेप में बताइए, या छोड़ दो कहें।',
          ),
          const _FieldSpec(
            name: 'addressLabel',
            optional: true,
            promptEn:
                'What is your address or a nearby landmark? Say skip if GPS is enough.',
            promptHi:
                'आपका पता या नज़दीकी लैंडमार्क क्या है? अगर GPS काफी है तो छोड़ दो कहें।',
          ),
        ];
      case VoiceFormId.welfare:
      case VoiceFormId.identityProfile:
        return const [];
    }
  }

  static _FieldSpec? _detectEditRequest(
    String lower,
    List<_FieldSpec> specs,
  ) {
    final wantsEdit = _matchesAny(lower, [
      'change ',
      'edit ',
      'update ',
      'badlo',
      'बदलो',
    ]);
    if (!wantsEdit) return null;
    for (final spec in specs) {
      final key = spec.name.toLowerCase();
      if (lower.contains(key)) return spec;
      if (key == 'address' && lower.contains('location')) return spec;
      if (key == 'addresslabel' && (lower.contains('address') || lower.contains('landmark') || lower.contains('location'))) {
        return spec;
      }
      if (key == 'emergencytype' && (lower.contains('type') || lower.contains('emergency'))) {
        return spec;
      }
      if (key == 'incidentlocation' && lower.contains('location')) return spec;
      if (key == 'preferreddatetime' && (lower.contains('time') || lower.contains('date'))) {
        return spec;
      }
      if (key == 'preferredschedule' && (lower.contains('time') || lower.contains('schedule'))) {
        return spec;
      }
      if (key == 'medicinenames' && lower.contains('medicine')) return spec;
      if (key == 'subject' && lower.contains('title')) return spec;
    }
    return null;
  }

  static String _buildSummary(
    VoiceFormId form,
    Map<String, Object> values,
    String lang,
  ) {
    switch (form) {
      case VoiceFormId.grievance:
        final title = values['title'] ?? '';
        final cat = values['category'] ?? 'other';
        final loc = values['location'] ?? '';
        return lang == 'hi'
            ? 'मैं "$title" ($cat)${loc.toString().isNotEmpty ? ' — पता: $loc' : ''} की शिकायत दर्ज करने के लिए तैयार हूँ। क्या मैं इसे भेज दूँ?'
            : 'I am ready to submit your grievance "$title" under ${cat.toString().replaceAll('_', ' ')}${loc.toString().isNotEmpty ? ' at $loc' : ''}. Do you want me to submit it?';
      case VoiceFormId.healthcare:
        final title = values['title'] ?? '';
        final addr = values['address'] ?? '';
        return lang == 'hi'
            ? 'मैं स्वास्थ्य अनुरोध "$title" (पता: $addr) भेजने के लिए तैयार हूँ। क्या मैं सबमिट कर दूँ?'
            : 'I am ready to submit your healthcare request "$title" at $addr. Should I submit it?';
      case VoiceFormId.service:
        final title = values['title'] ?? '';
        final loc = values['location'] ?? '';
        return lang == 'hi'
            ? 'मैं सहायता अनुरोध "$title" (पता: $loc) भेजने के लिए तैयार हूँ। क्या मैं सबमिट कर दूँ?'
            : 'I am ready to submit your service request "$title" at $loc. Should I submit it?';
      case VoiceFormId.wellness:
        return lang == 'hi'
            ? 'मैं आपकी आज की वेलनेस चेक-इन (${values['mood']}, दवाइयाँ: ${values['medicinesTaken']}) सेव करने के लिए तैयार हूँ। क्या मैं सबमिट कर दूँ?'
            : 'I am ready to save your wellness check-in (feeling ${values['mood']}, medicines: ${values['medicinesTaken']}). Should I submit it?';
      case VoiceFormId.safetyReport:
        final subj = values['subject'] ?? '';
        return lang == 'hi'
            ? 'मैं गोपनीय सुरक्षा रिपोर्ट "$subj" भेजने के लिए तैयार हूँ। क्या मैं इसे सबमिट कर दूँ?'
            : 'I am ready to submit your confidential safety report "$subj". Should I submit it?';
      case VoiceFormId.emergency:
        final typeLabel = (values['emergencyType'] ?? 'urgent_help')
            .toString()
            .replaceAll('_', ' ');
        return lang == 'hi'
            ? 'आपका Emergency SOS ($typeLabel) तैयार है। आपकी सुरक्षा के लिए मैं इसे अपने आप नहीं भेजूँगा — कृपया खुद लाल "Confirm & Send SOS Alert" बटन दबाएँ।'
            : 'Your Emergency SOS ($typeLabel) details are ready. For your safety, I will not send it automatically — please tap the red "Confirm & Send SOS Alert" button directly to send it.';
      default:
        return lang == 'hi'
            ? 'क्या मैं इसे सबमिट कर दूँ?'
            : 'Should I submit this now?';
    }
  }

  static VoiceEngineResult processTurn({
    required String rawInput,
    required VoiceFlowSession session,
  }) {
    final text = rawInput.trim();
    if (text.isEmpty) {
      return VoiceEngineResult(
        handled: false,
        reply: '',
        language: session.language,
        session: session,
      );
    }

    final lower = text.toLowerCase();
    final lang = _detectLanguage(text, session.language);

    // 1. Global stop command
    if (_isStop(lower)) {
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'ठीक है, मैं वॉइस सहायक बंद कर रहा हूँ।'
            : 'Okay, closing the voice assistant.',
        language: lang,
        session: session.copyWith(clearForm: true, language: lang),
        keepListening: false,
        shouldClose: true,
      );
    }

    // 2. If currently inside an active guided form flow
    if (session.isInFlow) {
      final form = session.activeForm!;
      final specs = _fieldsForForm(form, session.values);

      // Edit a specific field on demand
      final editField = _detectEditRequest(lower, specs);
      if (editField != null) {
        return VoiceEngineResult(
          handled: true,
          reply: lang == 'hi' ? editField.promptHi : editField.promptEn,
          language: lang,
          session: session.copyWith(
            expectedField: editField.name,
            awaitingConfirmation: false,
            language: lang,
          ),
          actions: [
            VoiceEngineAction(
              kind: VoiceActionKind.focusField,
              form: form,
              field: editField.name,
            ),
          ],
          keepListening: true,
        );
      }

      // Confirmation step
      if (session.awaitingConfirmation) {
        if (form == VoiceFormId.emergency && _isYes(lower)) {
          return VoiceEngineResult(
            handled: true,
            reply: lang == 'hi'
                ? 'आपकी सुरक्षा के लिए मैं SOS अपने आप नहीं भेज सकता। कृपया खुद लाल "Confirm & Send SOS Alert" बटन दबाएँ।'
                : 'For your safety, I cannot send an SOS automatically. Please tap the red "Confirm & Send SOS Alert" button directly.',
            language: lang,
            session: session.copyWith(language: lang),
            actions: [
              VoiceEngineAction(
                kind: VoiceActionKind.highlightSubmit,
                form: form,
              ),
            ],
            keepListening: false,
            collapsePanel: true,
          );
        }
        if (_isYes(lower)) {
          return VoiceEngineResult(
            handled: true,
            reply: lang == 'hi'
                ? 'ठीक है, मैं इसे सबमिट कर रहा हूँ...'
                : 'Submitting it now...',
            language: lang,
            session: session.copyWith(clearForm: true, language: lang),
            actions: [
              VoiceEngineAction(
                kind: VoiceActionKind.submitForm,
                form: form,
              ),
            ],
            keepListening: false,
          );
        }
        if (_isNo(lower)) {
          return VoiceEngineResult(
            handled: true,
            reply: lang == 'hi'
                ? 'ठीक है, मैंने इसे सबमिट नहीं किया। कुछ और मदद चाहिए?'
                : 'Okay, I did not submit it. What else can I help you with?',
            language: lang,
            session: session.copyWith(clearForm: true, language: lang),
            keepListening: false,
          );
        }
        return VoiceEngineResult(
          handled: true,
          reply: lang == 'hi'
              ? 'कृपया हाँ या नहीं कहें, या जैसे "लोकेशन बदलो" बोलें।'
              : 'Please say yes to submit, no to cancel, or say e.g. "change location".',
          language: lang,
          session: session.copyWith(language: lang),
          actions: [
            VoiceEngineAction(
              kind: VoiceActionKind.highlightSubmit,
              form: form,
            ),
          ],
          keepListening: true,
        );
      }

      // Cancel mid-form
      if (_isNo(lower) && session.expectedField != null) {
        final spec = specs.firstWhere(
          (s) => s.name == session.expectedField,
          orElse: () => specs.first,
        );
        if (!spec.isBool && spec.enumMatcher == null) {
          return VoiceEngineResult(
            handled: true,
            reply: lang == 'hi'
                ? 'ठीक है, मैंने यह फ़ॉर्म रद्द कर दिया।'
                : 'Okay, cancelled filling the form.',
            language: lang,
            session: session.copyWith(clearForm: true, language: lang),
            keepListening: false,
          );
        }
      }

      // Slot-filling the expected field
      if (session.expectedField != null) {
        final specIndex =
            specs.indexWhere((s) => s.name == session.expectedField);
        if (specIndex >= 0) {
          final spec = specs[specIndex];
          final nextValues = Map<String, Object>.from(session.values);
          final actions = <VoiceEngineAction>[];

          if (spec.optional && _isSkip(lower)) {
            nextValues[spec.name] = '';
          } else if (spec.isBool) {
            if (_isYes(lower)) {
              nextValues[spec.name] = true;
            } else if (_isNo(lower)) {
              nextValues[spec.name] = false;
            } else {
              return VoiceEngineResult(
                handled: true,
                reply: lang == 'hi'
                    ? 'कृपया हाँ या नहीं कहें।'
                    : 'Please answer yes or no.',
                language: lang,
                session: session.copyWith(language: lang),
                keepListening: true,
              );
            }
            actions.add(VoiceEngineAction(
              kind: VoiceActionKind.fillField,
              form: form,
              field: spec.name,
              value: nextValues[spec.name],
            ));
          } else if (spec.enumMatcher != null) {
            final matched = spec.enumMatcher!(lower);
            if (matched == null) {
              return VoiceEngineResult(
                handled: true,
                reply: lang == 'hi' ? spec.promptHi : spec.promptEn,
                language: lang,
                session: session.copyWith(language: lang),
                keepListening: true,
              );
            }
            nextValues[spec.name] = matched;
            actions.add(VoiceEngineAction(
              kind: VoiceActionKind.fillField,
              form: form,
              field: spec.name,
              value: matched,
            ));
          } else if (spec.isPhone) {
            final digits = text.replaceAll(RegExp(r'[^0-9+]'), '');
            if (digits.length < 7) {
              return VoiceEngineResult(
                handled: true,
                reply: lang == 'hi'
                    ? 'कृपया सही फ़ोन नंबर (कम से कम 7 अंक) बताइए।'
                    : 'Please give a valid phone number with at least 7 digits.',
                language: lang,
                session: session.copyWith(language: lang),
                keepListening: true,
              );
            }
            nextValues[spec.name] = digits;
            actions.add(VoiceEngineAction(
              kind: VoiceActionKind.fillField,
              form: form,
              field: spec.name,
              value: digits,
            ));
          } else {
            if (text.length < spec.minLength) {
              return VoiceEngineResult(
                handled: true,
                reply: lang == 'hi'
                    ? 'कृपया थोड़ा और स्पष्ट बताइए (कम से कम ${spec.minLength} अक्षर)।'
                    : 'Please say a few more words (at least ${spec.minLength} characters).',
                language: lang,
                session: session.copyWith(language: lang),
                keepListening: true,
              );
            }
            nextValues[spec.name] = text;
            actions.add(VoiceEngineAction(
              kind: VoiceActionKind.fillField,
              form: form,
              field: spec.name,
              value: text,
            ));
          }

          // Advance to next missing field, or confirmation
          if (specIndex + 1 < specs.length) {
            final nextSpec = specs[specIndex + 1];
            actions.add(VoiceEngineAction(
              kind: VoiceActionKind.focusField,
              form: form,
              field: nextSpec.name,
            ));
            return VoiceEngineResult(
              handled: true,
              reply: lang == 'hi' ? nextSpec.promptHi : nextSpec.promptEn,
              language: lang,
              session: session.copyWith(
                values: nextValues,
                expectedField: nextSpec.name,
                language: lang,
              ),
              actions: actions,
              keepListening: true,
            );
          }

          actions.add(VoiceEngineAction(
            kind: VoiceActionKind.highlightSubmit,
            form: form,
          ));
          return VoiceEngineResult(
            handled: true,
            reply: _buildSummary(form, nextValues, lang),
            language: lang,
            session: session.copyWith(
              values: nextValues,
              clearField: true,
              awaitingConfirmation: true,
              language: lang,
            ),
            actions: actions,
            keepListening: form != VoiceFormId.emergency,
            collapsePanel: form == VoiceFormId.emergency,
          );
        }
      }
    }

    // 3. New Navigation / Guided Flow Intents

    // Emergency SOS (STRICT: guides through fields, pre-fills details & location, NEVER auto-sends!)
    if (_matchesAny(lower, [
      'sos',
      'emergency',
      'emergecny',
      'urgent help',
      'help me now',
      'heart attack',
      'chest pain',
      "can't breathe",
      'cant breathe',
      'breathing problem',
      'stroke',
      'unconscious',
      'bleeding',
      'fell down',
      'i fell',
      'fire',
      'gas leak',
      'intruder',
      'ambulance',
      'dil ka daura',
      'seene mein dard',
      'saans nahi',
      'gir gaya',
      'gir gayi',
      'बचाओ',
      'बचाइए',
      'आपातकाल',
      'आपातकालीन',
      'इमरजेंसी',
      'एसओएस',
      'दिल का दौरा',
      'हार्ट अटैक',
      'सीने में दर्द',
      'सांस नहीं',
      'बेहोश',
      'खून बह',
      'गिर गया',
      'गिर गई',
      'एम्बुलेंस',
      'आग लग',
      'गैस लीक',
    ])) {
      final explicitType = _matchEmergencyTypeExplicit(lower);
      final extractedLoc = _extractLocationFromSentence(text);
      final initialValues = <String, Object>{
        'emergencyType': ?explicitType,
        'description': text,
        'addressLabel': ?extractedLoc,
      };
      final specs = _fieldsForForm(VoiceFormId.emergency, initialValues);
      final nextSpec = explicitType == null
          ? specs[0]
          : (extractedLoc == null ? specs[2] : null);
      final route = explicitType != null
          ? '/emergency?confirm=1&type=$explicitType'
          : '/emergency?confirm=1';

      final actions = <VoiceEngineAction>[
        VoiceEngineAction(
          kind: VoiceActionKind.navigate,
          route: route,
          form: VoiceFormId.emergency,
        ),
        const VoiceEngineAction(kind: VoiceActionKind.openEmergencyConfirm),
        if (explicitType != null)
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.emergency,
            field: 'emergencyType',
            value: explicitType,
          ),
        VoiceEngineAction(
          kind: VoiceActionKind.fillField,
          form: VoiceFormId.emergency,
          field: 'description',
          value: text,
        ),
        if (extractedLoc != null)
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.emergency,
            field: 'addressLabel',
            value: extractedLoc,
          ),
        if (nextSpec != null)
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.emergency,
            field: nextSpec.name,
          )
        else
          const VoiceEngineAction(
            kind: VoiceActionKind.highlightSubmit,
            form: VoiceFormId.emergency,
          ),
      ];

      if (nextSpec == null) {
        return VoiceEngineResult(
          handled: true,
          reply: lang == 'hi'
              ? 'कृपया तुरंत 112 या एम्बुलेंस 108 पर कॉल करें! मैंने Emergency SOS में आपका विवरण और स्थान ($extractedLoc) भर दिया है। सुरक्षा के लिए मैं इसे अपने आप नहीं भेज सकता — कृपया लाल "Confirm & Send SOS Alert" बटन खुद दबाएँ।'
              : 'If this is life-threatening, please call 112 or 108 immediately! I opened Emergency SOS and pre-filled your details and location ($extractedLoc). For your safety, please tap the red "Confirm & Send SOS Alert" button yourself.',
          language: lang,
          session: VoiceFlowSession(
            activeForm: VoiceFormId.emergency,
            awaitingConfirmation: true,
            values: initialValues,
            language: lang,
          ),
          actions: actions,
          keepListening: false,
          collapsePanel: true,
        );
      }

      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'यदि गंभीर स्थिति है तो तुरंत 112 या 108 पर कॉल करें। मैंने Emergency SOS खोलकर विवरण भर दिया है। ${nextSpec.promptHi}'
            : 'If this is life-threatening, please call 112 or 108 immediately. I opened Emergency SOS and filled your details. ${nextSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.emergency,
          expectedField: nextSpec.name,
          values: initialValues,
          language: lang,
        ),
        actions: actions,
        keepListening: true,
      );
    }

    // Digital ID & Profile
    if (_matchesAny(lower, [
      'id card',
      'digital id',
      'senior card',
      'my card',
      'identity',
      'profile',
      'my details',
      'update address',
      'update phone',
      'change address',
      'change phone',
      'change number',
      'emergency contact',
      'qr code',
      'ahid',
      'pehchan',
      'pechan',
      'प्रोफ़ाइल',
      'प्रोफाइल',
      'पहचान',
      'आईडी',
      'कार्ड',
      'क्यूआर',
      'पता बदलो',
      'नंबर बदलो',
      'इमरजेंसी नंबर',
      'इमरजेंसी कॉन्टैक्ट',
    ])) {
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने आपका डिजिटल ID कार्ड और प्रोफ़ाइल पेज खोल दिया है।'
            : 'Opening your Digital ID & Profile Details page.',
        language: lang,
        session: VoiceFlowSession(language: lang),
        actions: const [
          VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            route: '/identity-profile',
            form: VoiceFormId.identityProfile,
          ),
        ],
        keepListening: false,
      );
    }

    // Confidential Safety Report (checked BEFORE generic grievance "report/problem")
    if (_matchesAny(lower, [
      'fraud',
      'scam',
      'abuse',
      'safety report',
      'neglect',
      'cheat',
      'otp',
      'blackmail',
      'harass',
      'harassment',
      'theft',
      'stolen',
      'fake call',
      'phishing',
      'cyber',
      'dhokha',
      'thagi',
      'dhamki',
      'chori',
      'marpit',
      'धोखा',
      'ठगी',
      'फ्रॉड',
      'फर्जी',
      'ओटीपी',
      'दुर्व्यवहार',
      'धमकी',
      'चोरी',
      'मारपीट',
      'ब्लैकमेल',
      'पैसे कट',
      'पैसे ले लिए',
      'संदिग्ध',
    ])) {
      final cat = _matchSafetyCategory(lower) ?? 'financial_fraud';
      final initialValues = <String, Object>{'category': cat};
      final firstSpec =
          _fieldsForForm(VoiceFormId.safetyReport, initialValues).first;
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने गोपनीय सुरक्षा रिपोर्ट खोल दी है। ${firstSpec.promptHi}'
            : 'I opened Confidential Safety Reports. ${firstSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.safetyReport,
          expectedField: firstSpec.name,
          values: initialValues,
          language: lang,
        ),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 2,
            helpSubTab: 2,
            form: VoiceFormId.safetyReport,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.safetyReport,
            field: 'category',
            value: cat,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.safetyReport,
            field: firstSpec.name,
          ),
        ],
        keepListening: true,
      );
    }

    // Grievance / Pension Problem / Complaint
    if (_matchesAny(lower, [
      'grievance',
      'complaint',
      'complain',
      'report a problem',
      'report problem',
      'problem',
      'issue',
      'delayed',
      'not received',
      'not coming',
      'pension problem',
      'pension issue',
      'pension not',
      'pension delay',
      'pension stop',
      'pension nahi',
      'nahi aayi',
      'nahi mila',
      'my pension',
      'water problem',
      'electricity problem',
      'bill problem',
      'shikayat',
      'dikkat',
      'pareshani',
      'pareshaani',
      'takleef',
      'शिकायत',
      'समस्या',
      'दिक्कत',
      'परेशानी',
      'तकलीफ',
      'पेंशन नहीं',
      'बिजली नहीं',
      'पानी नहीं',
      'सड़क खराब',
      'बिल ज्यादा',
      'रिपोर्ट',
      'कंप्लेंट',
      'प्रॉब्लम',
      'इश्यू',
    ])) {
      final category = _matchGrievanceCategory(lower) ?? 'pension_benefits';
      final initialValues = <String, Object>{'category': category};
      final firstSpec = _fieldsForForm(VoiceFormId.grievance, initialValues).first;
      final catLabel = category.replaceAll('_', ' ');
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने शिकायत फ़ॉर्म खोलकर श्रेणी चुन ली है। ${firstSpec.promptHi}'
            : 'I opened the Grievance form and selected $catLabel. ${firstSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.grievance,
          expectedField: firstSpec.name,
          values: initialValues,
          language: lang,
        ),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 2,
            helpSubTab: 1,
            form: VoiceFormId.grievance,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.grievance,
            field: 'category',
            value: category,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.grievance,
            field: firstSpec.name,
          ),
        ],
        keepListening: true,
      );
    }

    // Welfare / Pension Schemes directory
    if (_matchesAny(lower, [
      'welfare',
      'scheme',
      'pension',
      'yojana',
      'sarkari',
      'govt scheme',
      'government scheme',
      'old age pension',
      'widow',
      'disability',
      'ration card',
      'ayushman',
      'subsidy',
      'योजना',
      'सरकारी योजना',
      'पेंशन',
      'वृद्धावस्था',
      'विधवा',
      'विकलांग',
      'दिव्यांग',
      'राशन कार्ड',
      'आयुष्मान',
      'सब्सिडी',
      'स्कीम',
      'वेलफेयर',
      'गवर्नमेंट',
    ])) {
      final search = _matchesAny(lower, ['widow', 'विधवा'])
          ? 'widow'
          : _matchesAny(lower, ['disability', 'विकलांग', 'दिव्यांग'])
              ? 'disability'
              : _matchesAny(lower, ['ration', 'food', 'राशन'])
                  ? 'ration'
                  : _matchesAny(lower, ['ayushman', 'आयुष्मान'])
                      ? 'ayushman'
                      : _matchesAny(lower, ['pension', 'पेंशन'])
                          ? 'pension'
                          : '';
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने पेंशन और सरकारी योजनाएँ खोल दी हैं।'
            : 'I opened Pension & Government Welfare Schemes${search.isNotEmpty ? ' and searched for "$search"' : ''}.',
        language: lang,
        session: VoiceFlowSession(language: lang),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 1,
            healthSubTab: 1,
            form: VoiceFormId.welfare,
          ),
          if (search.isNotEmpty)
            VoiceEngineAction(
              kind: VoiceActionKind.searchWelfare,
              form: VoiceFormId.welfare,
              value: search,
            ),
        ],
        keepListening: false,
      );
    }

    // Healthcare & Medicine Delivery
    if (_matchesAny(lower, [
      'doctor',
      'hospital',
      'clinic',
      'medicine',
      'medicines',
      'meds',
      'tablet',
      'tablets',
      'pill',
      'prescription',
      'medical',
      'healthcare',
      'appointment',
      'opd',
      'nurse',
      'caregiver',
      'pharmacy',
      'checkup',
      'check-up',
      'blood test',
      'blood pressure',
      'sugar',
      'fever',
      'cough',
      'cold',
      'dawai',
      'dawa',
      'goli',
      'bukhar',
      'khansi',
      'aspatal',
      'दवाई',
      'दवाइयाँ',
      'दवा',
      'गोली',
      'पर्चा',
      'डॉक्टर',
      'अस्पताल',
      'क्लिनिक',
      'स्वास्थ्य',
      'मेडिकल',
      'मेडिसिन',
      'हेल्थ',
      'हेल्थकेयर',
      'हॉस्पिटल',
      'चिकित्सा',
      'इलाज',
      'अपॉइंटमेंट',
      'नर्स',
      'फार्मेसी',
      'जांच',
      'चेकअप',
      'बुखार',
      'खांसी',
      'जुकाम',
      'शुगर',
      'बीपी',
    ])) {
      final kind = _matchHealthcareKind(lower) ?? 'appointment_assistance';
      final initialValues = <String, Object>{'requestKind': kind};
      final firstSpec =
          _fieldsForForm(VoiceFormId.healthcare, initialValues).first;
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने स्वास्थ्य व दवाई सहायता खोल दी है। ${firstSpec.promptHi}'
            : 'I opened Healthcare & Medicine Assistance and selected ${kind.replaceAll('_', ' ')}. ${firstSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.healthcare,
          expectedField: firstSpec.name,
          values: initialValues,
          language: lang,
        ),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 1,
            healthSubTab: 0,
            form: VoiceFormId.healthcare,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.healthcare,
            field: 'requestKind',
            value: kind,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.healthcare,
            field: firstSpec.name,
          ),
        ],
        keepListening: true,
      );
    }

    // Daily Wellness Check-in
    if (_matchesAny(lower, [
      'wellness',
      'check in',
      'check-in',
      'checkin',
      'daily log',
      'streak',
      'mood',
      'feeling',
      'tabiyat',
      'rozana',
      'तबीयत',
      'वेलनेस',
      'डेली चेक',
      'दैनिक चेक',
      'चेक इन',
      'चेक-इन',
      'मूड',
      'स्ट्रीक',
    ])) {
      final firstSpec = _fieldsForForm(VoiceFormId.wellness, const {}).first;
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने डेली वेलनेस चेक-इन खोल दिया है। ${firstSpec.promptHi}'
            : 'I opened Daily Wellness Check-In. ${firstSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.wellness,
          expectedField: firstSpec.name,
          values: const {},
          language: lang,
        ),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 3,
            form: VoiceFormId.wellness,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.wellness,
            field: firstSpec.name,
          ),
        ],
        keepListening: true,
      );
    }

    // Assistance Services (grocery, transport, companion, home help)
    if (_matchesAny(lower, [
      'grocery',
      'groceries',
      'vegetable',
      'vegetables',
      'fruit',
      'fruits',
      'milk',
      'market',
      'shopping',
      'sabzi',
      'bazar',
      'transport',
      'ride',
      'cab',
      'taxi',
      'auto',
      'drop me',
      'escort',
      'accompany',
      'companion',
      'lonely',
      'alone',
      'service',
      'home help',
      'cleaning',
      'maid',
      'cook',
      'plumber',
      'electrician',
      'volunteer',
      'volunter',
      'helper',
      'safai',
      'khana',
      'gaadi',
      'akela',
      'किराना',
      'सब्जी',
      'फल',
      'दूध',
      'बाज़ार',
      'बाजार',
      'सामान',
      'ऑटो',
      'टैक्सी',
      'कैब',
      'गाड़ी',
      'सवारी',
      'ले चलो',
      'अकेला',
      'बात करनी',
      'सफाई',
      'काम वाली',
      'खाना',
      'प्लंबर',
      'इलेक्ट्रीशियन',
      'घर का काम',
      'घरेलू मदद',
      'सहायता सेवा',
      'सर्विस',
      'ग्रोसरी',
      'ट्रांसपोर्ट',
      'स्वयंसेवक',
      'वॉलंटियर',
      'मददगार',
    ])) {
      final type = _matchServiceType(lower) ?? 'grocery_assistance';
      final initialValues = <String, Object>{'serviceType': type};
      final firstSpec = _fieldsForForm(VoiceFormId.service, initialValues).first;
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi'
            ? 'मैंने सहायता सेवा फ़ॉर्म खोल दिया है। ${firstSpec.promptHi}'
            : 'I opened Assistance Services and selected ${type.replaceAll('_', ' ')}. ${firstSpec.promptEn}',
        language: lang,
        session: VoiceFlowSession(
          activeForm: VoiceFormId.service,
          expectedField: firstSpec.name,
          values: initialValues,
          language: lang,
        ),
        actions: [
          const VoiceEngineAction(
            kind: VoiceActionKind.navigate,
            mainTab: 2,
            helpSubTab: 0,
            form: VoiceFormId.service,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.fillField,
            form: VoiceFormId.service,
            field: 'serviceType',
            value: type,
          ),
          VoiceEngineAction(
            kind: VoiceActionKind.focusField,
            form: VoiceFormId.service,
            field: firstSpec.name,
          ),
        ],
        keepListening: true,
      );
    }

    // Home navigation
    if (_matchesAny(lower, [
      'go home',
      'back to home',
      'home screen',
      'main page',
      'main menu',
      'dashboard',
      'start page',
      'होम',
      'घर वापस',
      'मुख्य पेज',
      'वापस जाओ',
      'मेन मेनू',
    ]) || lower == 'home') {
      return VoiceEngineResult(
        handled: true,
        reply: lang == 'hi' ? 'होम स्क्रीन खोल रहा हूँ।' : 'Going back to Home.',
        language: lang,
        session: VoiceFlowSession(language: lang),
        actions: const [
          VoiceEngineAction(kind: VoiceActionKind.navigate, mainTab: 0),
        ],
        keepListening: false,
      );
    }

    // Not a local guided command -> let caller fall back to /api/assistant/turn
    return VoiceEngineResult(
      handled: false,
      reply: '',
      language: lang,
      session: session.copyWith(language: lang),
    );
  }
}
