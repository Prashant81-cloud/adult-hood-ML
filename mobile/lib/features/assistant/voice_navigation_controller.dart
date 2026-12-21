import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

enum VoiceFormId {
  grievance,
  healthcare,
  service,
  wellness,
  safetyReport,
  emergency,
  welfare,
  identityProfile,
}

enum VoiceCommandType {
  fillField,
  focusField,
  submitForm,
  openEmergencyConfirm,
  searchWelfare,
}

class VoiceUiCommand {
  const VoiceUiCommand({
    required this.seq,
    required this.type,
    required this.form,
    this.field,
    this.value,
  });

  final int seq;
  final VoiceCommandType type;
  final VoiceFormId form;
  final String? field;
  final Object? value;
}

class VoiceSubmissionResult {
  const VoiceSubmissionResult({
    required this.form,
    required this.success,
    required this.message,
  });

  final VoiceFormId form;
  final bool success;
  final String message;
}

class VoiceNavState {
  const VoiceNavState({
    this.navSeq = 0,
    this.mainTabIndex,
    this.healthSubTabIndex,
    this.helpSubTabIndex,
    this.pendingRoute,
    this.highlightedForm,
    this.highlightedField,
    this.highlightSubmit = false,
    this.lastCommand,
  });

  final int navSeq;
  final int? mainTabIndex;
  final int? healthSubTabIndex;
  final int? helpSubTabIndex;
  final String? pendingRoute;
  final VoiceFormId? highlightedForm;
  final String? highlightedField;
  final bool highlightSubmit;
  final VoiceUiCommand? lastCommand;

  bool isFieldHighlighted(VoiceFormId form, String field) =>
      highlightedForm == form && highlightedField == field;

  bool isSubmitHighlighted(VoiceFormId form) =>
      highlightedForm == form && highlightSubmit;

  VoiceNavState copyWith({
    int? navSeq,
    int? mainTabIndex,
    int? healthSubTabIndex,
    int? helpSubTabIndex,
    String? pendingRoute,
    bool clearRoute = false,
    VoiceFormId? highlightedForm,
    bool clearHighlight = false,
    String? highlightedField,
    bool clearField = false,
    bool? highlightSubmit,
    VoiceUiCommand? lastCommand,
  }) {
    return VoiceNavState(
      navSeq: navSeq ?? this.navSeq,
      mainTabIndex: mainTabIndex ?? this.mainTabIndex,
      healthSubTabIndex: healthSubTabIndex ?? this.healthSubTabIndex,
      helpSubTabIndex: helpSubTabIndex ?? this.helpSubTabIndex,
      pendingRoute: clearRoute ? null : (pendingRoute ?? this.pendingRoute),
      highlightedForm:
          clearHighlight ? null : (highlightedForm ?? this.highlightedForm),
      highlightedField: (clearHighlight || clearField)
          ? null
          : (highlightedField ?? this.highlightedField),
      highlightSubmit:
          clearHighlight ? false : (highlightSubmit ?? this.highlightSubmit),
      lastCommand: lastCommand ?? this.lastCommand,
    );
  }
}

class VoiceNavigationController extends Notifier<VoiceNavState> {
  int _seq = 0;
  final _resultController = StreamController<VoiceSubmissionResult>.broadcast();

  Stream<VoiceSubmissionResult> get submissionResults =>
      _resultController.stream;

  @override
  VoiceNavState build() {
    ref.onDispose(_resultController.close);
    return const VoiceNavState();
  }

  int _nextSeq() => ++_seq;

  void navigateTo({
    int? mainTab,
    int? healthSubTab,
    int? helpSubTab,
    String? route,
    VoiceFormId? highlightForm,
  }) {
    state = state.copyWith(
      navSeq: _nextSeq(),
      mainTabIndex: mainTab,
      healthSubTabIndex: healthSubTab,
      helpSubTabIndex: helpSubTab,
      pendingRoute: route,
      clearRoute: route == null,
      highlightedForm: highlightForm,
      clearField: true,
      highlightSubmit: false,
    );
  }

  void consumePendingRoute() {
    if (state.pendingRoute != null) {
      state = state.copyWith(clearRoute: true);
    }
  }

  void fillField(VoiceFormId form, String field, Object value) {
    state = state.copyWith(
      highlightedForm: form,
      highlightedField: field,
      highlightSubmit: false,
      lastCommand: VoiceUiCommand(
        seq: _nextSeq(),
        type: VoiceCommandType.fillField,
        form: form,
        field: field,
        value: value,
      ),
    );
  }

  void focusField(VoiceFormId form, String field) {
    state = state.copyWith(
      highlightedForm: form,
      highlightedField: field,
      highlightSubmit: false,
      lastCommand: VoiceUiCommand(
        seq: _nextSeq(),
        type: VoiceCommandType.focusField,
        form: form,
        field: field,
      ),
    );
  }

  void highlightSubmit(VoiceFormId form) {
    state = state.copyWith(
      highlightedForm: form,
      clearField: true,
      highlightSubmit: true,
    );
  }

  void submitForm(VoiceFormId form) {
    state = state.copyWith(
      highlightedForm: form,
      clearField: true,
      highlightSubmit: false,
      lastCommand: VoiceUiCommand(
        seq: _nextSeq(),
        type: VoiceCommandType.submitForm,
        form: form,
      ),
    );
  }

  void openEmergencyConfirm() {
    state = state.copyWith(
      highlightedForm: VoiceFormId.emergency,
      clearField: true,
      highlightSubmit: true,
      lastCommand: VoiceUiCommand(
        seq: _nextSeq(),
        type: VoiceCommandType.openEmergencyConfirm,
        form: VoiceFormId.emergency,
      ),
    );
  }

  void searchWelfare(String query) {
    state = state.copyWith(
      highlightedForm: VoiceFormId.welfare,
      clearField: true,
      highlightSubmit: false,
      lastCommand: VoiceUiCommand(
        seq: _nextSeq(),
        type: VoiceCommandType.searchWelfare,
        form: VoiceFormId.welfare,
        value: query,
      ),
    );
  }

  void reportSubmissionResult(VoiceSubmissionResult result) {
    if (!_resultController.isClosed) {
      _resultController.add(result);
    }
    if (result.success) {
      clearHighlights();
    }
  }

  void clearHighlights() {
    state = state.copyWith(clearHighlight: true);
  }
}

final voiceNavigationProvider =
    NotifierProvider<VoiceNavigationController, VoiceNavState>(
  VoiceNavigationController.new,
);
