import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/config/app_config.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/change_password_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/identity/identity_profile_screen.dart';
import 'features/shell/senior_shell.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(authControllerProvider);

  return GoRouter(
    initialLocation: '/',
    redirect: (context, state) {
      final path = state.matchedLocation;

      if (auth.isBootstrapping) {
        return path == '/loading' ? null : '/loading';
      }

      if (!auth.isAuthenticated) {
        return path == '/login' ? null : '/login';
      }

      if (auth.user!.mustChangePassword) {
        return path == '/change-password' ? null : '/change-password';
      }

      if (path == '/loading' || path == '/login' || path == '/change-password') {
        return '/';
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/loading',
        builder: (_, _) => const _SplashScreen(),
      ),
      GoRoute(
        path: '/login',
        builder: (_, _) => const LoginScreen(),
      ),
      GoRoute(
        path: '/change-password',
        builder: (_, _) => const ChangePasswordScreen(),
      ),
      GoRoute(
        path: '/',
        builder: (_, _) => const SeniorShellScreen(),
      ),
      GoRoute(
        path: '/identity-profile',
        builder: (_, _) => const IdentityProfileScreen(),
      ),
    ],
  );
});

class AdultHoodSeniorApp extends ConsumerWidget {
  const AdultHoodSeniorApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      routerConfig: router,
    );
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.volunteer_activism_rounded,
              size: 48,
              color: AppColors.primary,
            ),
            SizedBox(height: 12),
            Text(
              AppConfig.appName,
              style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
            ),
            SizedBox(height: 16),
            CircularProgressIndicator(),
          ],
        ),
      ),
    );
  }
}
