import 'package:flutter_test/flutter_test.dart';

import 'package:adulthood_senior_mobile/features/assistant/voice_flow_engine.dart';
import 'package:adulthood_senior_mobile/features/assistant/voice_navigation_controller.dart';

void main() {
  test('Full guided Pension grievance flow navigates, fills, validates, confirms, and submits', () {
    // Turn 1: user asks to report a problem for pension
    final t1 = VoiceFlowEngine.processTurn(
      rawInput: 'I want to report a problem for my pension',
      session: const VoiceFlowSession(),
    );
    expect(t1.handled, isTrue);
    expect(t1.keepListening, isTrue);
    expect(t1.session.activeForm, VoiceFormId.grievance);
    expect(t1.session.expectedField, 'title');
    expect(
      t1.actions.any((a) =>
          a.kind == VoiceActionKind.navigate &&
          a.mainTab == 2 &&
          a.helpSubTab == 1),
      isTrue,
    );
    expect(
      t1.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'category' &&
          a.value == 'pension_benefits'),
      isTrue,
    );

    // Turn 2: title
    final t2 = VoiceFlowEngine.processTurn(
      rawInput: 'Pension delayed three months',
      session: t1.session,
    );
    expect(t2.session.expectedField, 'description');
    expect(
      t2.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'title' &&
          a.value == 'Pension delayed three months'),
      isTrue,
    );

    // Turn 3a: description too short -> rejected, stays on description
    final t3Bad = VoiceFlowEngine.processTurn(
      rawInput: 'late',
      session: t2.session,
    );
    expect(t3Bad.session.expectedField, 'description');

    // Turn 3b: valid description
    final t3 = VoiceFlowEngine.processTurn(
      rawInput: 'My old age pension has not arrived since October',
      session: t3Bad.session,
    );
    expect(t3.session.expectedField, 'location');

    // Turn 4: location -> moves to confirmation
    final t4 = VoiceFlowEngine.processTurn(
      rawInput: 'Sector 18 Jaipur',
      session: t3.session,
    );
    expect(t4.session.awaitingConfirmation, isTrue);
    expect(
      t4.actions.any((a) => a.kind == VoiceActionKind.highlightSubmit),
      isTrue,
    );

    // Turn 5: explicit YES -> emits submitForm
    final t5 = VoiceFlowEngine.processTurn(
      rawInput: 'yes please submit',
      session: t4.session,
    );
    expect(t5.session.isInFlow, isFalse);
    expect(
      t5.actions.any((a) =>
          a.kind == VoiceActionKind.submitForm &&
          a.form == VoiceFormId.grievance),
      isTrue,
    );
  });

  test('Hindi/Hinglish affirmative and cancel commands work', () {
    final start = VoiceFlowEngine.processTurn(
      rawInput: 'मेरी पेंशन की शिकायत करनी है',
      session: const VoiceFlowSession(),
    );
    expect(start.language, 'hi');
    expect(start.session.activeForm, VoiceFormId.grievance);

    final cancel = VoiceFlowEngine.processTurn(
      rawInput: 'nahi',
      session: start.session,
    );
    expect(cancel.session.isInFlow, isFalse);
    expect(
      cancel.actions.any((a) => a.kind == VoiceActionKind.submitForm),
      isFalse,
    );
  });

  test('Emergency SOS guides through fields, opens confirmation panel, and NEVER auto-submits', () {
    // Generic trigger asks for emergencyType first
    final generic = VoiceFlowEngine.processTurn(
      rawInput: 'Trigger SOS',
      session: const VoiceFlowSession(),
    );
    expect(generic.handled, isTrue);
    expect(generic.keepListening, isTrue);
    expect(generic.collapsePanel, isFalse);
    expect(generic.session.activeForm, VoiceFormId.emergency);
    expect(generic.session.expectedField, 'emergencyType');
    expect(
      generic.actions.any((a) =>
          a.kind == VoiceActionKind.navigate &&
          a.route == '/emergency?confirm=1'),
      isTrue,
    );

    // Specific trigger pre-fills type + description and jumps straight to addressLabel
    final sos = VoiceFlowEngine.processTurn(
      rawInput: 'SOS emergency I fell down',
      session: const VoiceFlowSession(),
    );
    expect(sos.handled, isTrue);
    expect(sos.keepListening, isTrue);
    expect(sos.collapsePanel, isFalse);
    expect(sos.session.activeForm, VoiceFormId.emergency);
    expect(sos.session.expectedField, 'addressLabel');
    expect(
      sos.actions.any((a) =>
          a.kind == VoiceActionKind.navigate &&
          a.route == '/emergency?confirm=1&type=fall_injury'),
      isTrue,
    );
    expect(
      sos.actions.any((a) => a.kind == VoiceActionKind.openEmergencyConfirm),
      isTrue,
    );
    expect(
      sos.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'emergencyType' &&
          a.value == 'fall_injury'),
      isTrue,
    );
    expect(
      sos.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'description' &&
          a.value == 'SOS emergency I fell down'),
      isTrue,
    );

    // Fill address/landmark -> highlights red button, collapses popup, never submits
    final s3 = VoiceFlowEngine.processTurn(
      rawInput: 'House 12 Sector 14',
      session: sos.session,
    );
    expect(s3.session.awaitingConfirmation, isTrue);
    expect(s3.keepListening, isFalse);
    expect(s3.collapsePanel, isTrue);
    expect(
      s3.actions.any((a) => a.kind == VoiceActionKind.highlightSubmit),
      isTrue,
    );
    expect(
      s3.actions.any((a) => a.kind == VoiceActionKind.submitForm),
      isFalse,
    );

    // Even if user says YES, Emergency SOS must NEVER auto-submit
    final s4 = VoiceFlowEngine.processTurn(
      rawInput: 'yes send it now',
      session: s3.session,
    );
    expect(
      s4.actions.any((a) => a.kind == VoiceActionKind.submitForm),
      isFalse,
    );
    expect(s4.collapsePanel, isTrue);
  });

  test('Healthcare medicine delivery flow asks for medicineNames and phone validation', () {
    final t1 = VoiceFlowEngine.processTurn(
      rawInput: 'I need medicine delivery',
      session: const VoiceFlowSession(),
    );
    expect(t1.session.activeForm, VoiceFormId.healthcare);
    expect(t1.session.expectedField, 'title');

    final t2 = VoiceFlowEngine.processTurn(
      rawInput: 'BP tablets refill',
      session: t1.session,
    );
    final t3 = VoiceFlowEngine.processTurn(
      rawInput: 'Please send my monthly blood pressure tablets',
      session: t2.session,
    );
    expect(t3.session.expectedField, 'medicineNames');

    final t4 = VoiceFlowEngine.processTurn(
      rawInput: 'Amlodipine 5mg',
      session: t3.session,
    );
    expect(t4.session.expectedField, 'address');

    final t5 = VoiceFlowEngine.processTurn(
      rawInput: '22 Civil Lines Jaipur',
      session: t4.session,
    );
    expect(t5.session.expectedField, 'phone');

    final badPhone = VoiceFlowEngine.processTurn(
      rawInput: '123',
      session: t5.session,
    );
    expect(badPhone.session.expectedField, 'phone');

    final goodPhone = VoiceFlowEngine.processTurn(
      rawInput: '9876543210',
      session: badPhone.session,
    );
    expect(goodPhone.session.expectedField, 'preferredDateTime');
  });

  test('Daily Wellness flow handles mood, medicines, yes/no switches, and submit', () {
    final t1 = VoiceFlowEngine.processTurn(
      rawInput: 'daily check in',
      session: const VoiceFlowSession(),
    );
    expect(t1.session.activeForm, VoiceFormId.wellness);
    final t2 = VoiceFlowEngine.processTurn(rawInput: 'good', session: t1.session);
    final t3 = VoiceFlowEngine.processTurn(rawInput: 'yes', session: t2.session);
    final t4 = VoiceFlowEngine.processTurn(rawInput: 'no', session: t3.session);
    final t5 = VoiceFlowEngine.processTurn(rawInput: 'yes', session: t4.session);
    expect(t5.session.awaitingConfirmation, isTrue);

    final submit = VoiceFlowEngine.processTurn(rawInput: 'haan', session: t5.session);
    expect(
      submit.actions.any((a) =>
          a.kind == VoiceActionKind.submitForm &&
          a.form == VoiceFormId.wellness),
      isTrue,
    );
  });

  test('Stop command closes assistant cleanly', () {
    final stop = VoiceFlowEngine.processTurn(
      rawInput: 'band karo',
      session: const VoiceFlowSession(),
    );
    expect(stop.shouldClose, isTrue);
    expect(stop.keepListening, isFalse);
  });

  test('Heart attack in Jaipur opens SOS, pre-fills description & location, and never auto-submits', () {
    final res = VoiceFlowEngine.processTurn(
      rawInput: 'I am having a heart attack in Jaipur help me',
      session: const VoiceFlowSession(),
    );
    expect(res.handled, isTrue);
    expect(res.collapsePanel, isTrue);
    expect(res.keepListening, isFalse);
    expect(res.reply, contains('112'));
    expect(res.reply, contains('Jaipur'));
    expect(
      res.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'emergencyType' &&
          a.value == 'medical_assistance'),
      isTrue,
    );
    expect(
      res.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'addressLabel' &&
          a.value == 'Jaipur'),
      isTrue,
    );
    expect(
      res.actions.any((a) => a.kind == VoiceActionKind.submitForm),
      isFalse,
    );
  });

  test('Hindi and English intent routing avoids cross-module collisions', () {
    // "मेडिकल सहायता चाहिए" -> Healthcare (NOT Grocery Assistance)
    final med = VoiceFlowEngine.processTurn(
      rawInput: 'मेडिकल सहायता चाहिए',
      session: const VoiceFlowSession(),
    );
    expect(med.session.activeForm, VoiceFormId.healthcare);

    // "Report a bank fraud" -> Safety Reports (NOT Grievance)
    final fraud = VoiceFlowEngine.processTurn(
      rawInput: 'Report a bank fraud call',
      session: const VoiceFlowSession(),
    );
    expect(fraud.session.activeForm, VoiceFormId.safetyReport);

    // "मेरी पेंशन नहीं आई" -> Grievance (NOT Welfare directory)
    final pensionIssue = VoiceFlowEngine.processTurn(
      rawInput: 'मेरी पेंशन नहीं आई',
      session: const VoiceFlowSession(),
    );
    expect(pensionIssue.session.activeForm, VoiceFormId.grievance);

    // "विधवा पेंशन योजना" -> Welfare search 'widow'
    final scheme = VoiceFlowEngine.processTurn(
      rawInput: 'विधवा पेंशन योजना',
      session: const VoiceFlowSession(),
    );
    expect(
      scheme.actions.any((a) =>
          a.kind == VoiceActionKind.searchWelfare && a.value == 'widow'),
      isTrue,
    );

    // "मुझे टैक्सी चाहिए" -> Services transportation_assistance
    final taxi = VoiceFlowEngine.processTurn(
      rawInput: 'मुझे टैक्सी चाहिए',
      session: const VoiceFlowSession(),
    );
    expect(taxi.session.activeForm, VoiceFormId.service);
    expect(
      taxi.actions.any((a) =>
          a.kind == VoiceActionKind.fillField &&
          a.field == 'serviceType' &&
          a.value == 'transportation_assistance'),
      isTrue,
    );

    // "इमरजेंसी फॉर्म खोलो" -> Emergency SOS overlay
    final hiEmergency = VoiceFlowEngine.processTurn(
      rawInput: 'इमरजेंसी फॉर्म खोलो',
      session: const VoiceFlowSession(),
    );
    expect(hiEmergency.session.activeForm, VoiceFormId.emergency);
    expect(
      hiEmergency.actions.any((a) =>
          a.kind == VoiceActionKind.navigate &&
          (a.route?.startsWith('/emergency') ?? false)),
      isTrue,
    );
  });
}
