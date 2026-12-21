import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../assistant/floating_voice_assistant.dart';
import '../auth/auth_controller.dart';
import '../emergency/emergency_screen.dart';
import '../grievances/grievances_screen.dart';
import '../healthcare/healthcare_screen.dart';
import '../notifications/notifications_sheet.dart';
import '../reports/safety_reports_screen.dart';
import '../services/services_screen.dart';
import '../welfare/welfare_screen.dart';
import '../wellness/wellness_screen.dart';

class SeniorShellScreen extends ConsumerStatefulWidget {
  const SeniorShellScreen({super.key});

  @override
  ConsumerState<SeniorShellScreen> createState() => _SeniorShellScreenState();
}

class _SeniorShellScreenState extends ConsumerState<SeniorShellScreen> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authControllerProvider).user;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(AppConfig.appName, style: TextStyle(fontSize: 18)),
            if (user != null)
              Text(
                user.name,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.textMuted,
                ),
              ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Digital ID & Profile',
            onPressed: () => context.push('/identity-profile'),
            icon: const Icon(Icons.badge_outlined),
          ),
          const NotificationBellButton(),
          IconButton(
            tooltip: 'Sign out',
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: Stack(
        children: [
          IndexedStack(
            index: _tabIndex,
            children: [
              _HomeTab(onSelectTab: (i) => setState(() => _tabIndex = i)),
              const _HealthWelfareTab(),
              const _HelpTab(),
              const _WellnessTab(),
            ],
          ),
          const Positioned(
            right: 16,
            bottom: 16,
            child: FloatingVoiceAssistant(),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home),
            label: 'Home',
          ),
          NavigationDestination(
            icon: Icon(Icons.medical_services_outlined),
            selectedIcon: Icon(Icons.medical_services),
            label: 'Health',
          ),
          NavigationDestination(
            icon: Icon(Icons.support_agent_outlined),
            selectedIcon: Icon(Icons.support_agent),
            label: 'Help',
          ),
          NavigationDestination(
            icon: Icon(Icons.favorite_outline),
            selectedIcon: Icon(Icons.favorite),
            label: 'Wellness',
          ),
        ],
      ),
    );
  }
}

class _HomeTab extends StatelessWidget {
  const _HomeTab({required this.onSelectTab});

  final ValueChanged<int> onSelectTab;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
      children: [
        const EmergencyScreen(embedded: true),
        const SizedBox(height: 18),
        Text(
          'Quick Access',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 10),
        Card(
          child: ListTile(
            leading: const Icon(Icons.badge_outlined, color: AppColors.primary),
            title: const Text(
              'Digital ID & Profile Details',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            subtitle: const Text(
              'View or share your ID card, QR code & emergency contact',
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/identity-profile'),
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: Card(
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => onSelectTab(1),
                  child: const Padding(
                    padding: EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.medical_services_outlined,
                            color: AppColors.primary),
                        SizedBox(height: 8),
                        Text('Health & Welfare',
                            style: TextStyle(fontWeight: FontWeight.w700)),
                        Text('Doctors, meds & pension',
                            style: TextStyle(
                                fontSize: 12, color: AppColors.textMuted)),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Card(
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => onSelectTab(3),
                  child: const Padding(
                    padding: EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.favorite_outline, color: AppColors.primary),
                        SizedBox(height: 8),
                        Text('Daily Wellness',
                            style: TextStyle(fontWeight: FontWeight.w700)),
                        Text('4-question check-in',
                            style: TextStyle(
                                fontSize: 12, color: AppColors.textMuted)),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Card(
          child: ListTile(
            leading:
                const Icon(Icons.support_agent_outlined, color: AppColors.primary),
            title: const Text(
              'Services, Grievances & Safety',
              style: TextStyle(fontWeight: FontWeight.w600),
            ),
            subtitle: const Text(
              'Request home help, file grievances, or submit confidential reports',
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => onSelectTab(2),
          ),
        ),
      ],
    );
  }
}

class _HealthWelfareTab extends StatelessWidget {
  const _HealthWelfareTab();

  @override
  Widget build(BuildContext context) {
    return const DefaultTabController(
      length: 2,
      child: Column(
        children: [
          Material(
            color: AppColors.surface,
            child: TabBar(
              labelColor: AppColors.primary,
              unselectedLabelColor: AppColors.textMuted,
              indicatorColor: AppColors.primary,
              tabs: [
                Tab(text: 'Healthcare & Meds'),
                Tab(text: 'Pension & Welfare'),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              children: [
                HealthcareScreen(),
                WelfareScreen(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HelpTab extends StatelessWidget {
  const _HelpTab();

  @override
  Widget build(BuildContext context) {
    return const DefaultTabController(
      length: 3,
      child: Column(
        children: [
          Material(
            color: AppColors.surface,
            child: TabBar(
              labelColor: AppColors.primary,
              unselectedLabelColor: AppColors.textMuted,
              indicatorColor: AppColors.primary,
              tabs: [
                Tab(text: 'Services'),
                Tab(text: 'Grievances'),
                Tab(text: 'Safety'),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              children: [
                ServicesScreen(),
                GrievancesScreen(),
                SafetyReportsScreen(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _WellnessTab extends StatelessWidget {
  const _WellnessTab();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
      children: const [
        WellnessScreen(embedded: true),
      ],
    );
  }
}
