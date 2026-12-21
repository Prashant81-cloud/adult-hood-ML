import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:adulthood_senior_mobile/core/config/app_config.dart';
import 'package:adulthood_senior_mobile/core/constants/app_constants.dart';
import 'package:adulthood_senior_mobile/core/widgets/common_widgets.dart';

void main() {
  test('AppConfig apiBaseUrl defaults to Render URL without trailing slash', () {
    expect(AppConfig.apiBaseUrl.endsWith('/'), isFalse);
    expect(AppConfig.apiBaseUrl, contains('https://'));
  });

  test('toneForStatus maps core statuses accurately', () {
    expect(toneForStatus('resolved'), PillTone.success);
    expect(toneForStatus('completed'), PillTone.success);
    expect(toneForStatus('triggered'), PillTone.danger);
    expect(toneForStatus('under_review'), PillTone.warning);
    expect(toneForStatus('in_progress'), PillTone.info);
  });

  test('AppConstants includes all emergency types', () {
    expect(AppConstants.emergencyTypeLabels.keys, contains('medical_assistance'));
    expect(AppConstants.emergencyTypeLabels.keys, contains('fall_injury'));
    expect(AppConstants.emergencyTypeLabels.keys, contains('urgent_help'));
  });

  testWidgets('StatusPill and MessageBanner render labels', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              StatusPill(label: 'Active', tone: PillTone.primary),
              MessageBanner.success('Saved successfully'),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Saved successfully'), findsOneWidget);
  });
}
