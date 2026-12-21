import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/providers/app_providers.dart';
import 'auth_models.dart';

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    Future.microtask(bootstrap);
    return const AuthState(isBootstrapping: true);
  }

  ApiClient get _api => ref.read(apiClientProvider);

  Future<void> bootstrap() async {
    final hasCookies = await _api.hasAnyAuthCookie();
    if (!hasCookies) {
      state = const AuthState(isBootstrapping: false);
      return;
    }
    try {
      final data = await _api.get('/api/auth/me');
      final user = AppUser.fromJson(
        Map<String, dynamic>.from(data['user'] as Map),
      );
      if (!user.isSenior) {
        await _rejectNonSenior();
        return;
      }
      state = AuthState(user: user, isBootstrapping: false);
      if (!user.mustChangePassword) {
        await ref.read(socketServiceProvider).connect();
      }
    } catch (_) {
      await _api.clearCookies();
      state = const AuthState(isBootstrapping: false);
    }
  }

  Future<void> _rejectNonSenior() async {
    try {
      await _api.post('/api/auth/logout', skipAutoRefresh: true);
    } catch (_) {
      // Ignore logout failure while rejecting non-senior account
    }
    await _api.clearCookies();
    ref.read(socketServiceProvider).disconnect();
    state = const AuthState(
      isBootstrapping: false,
      error:
          'This mobile app is exclusively for Senior Citizens. Please use the adultHOOD web portal for Admin, Personnel, or Volunteer accounts.',
    );
  }

  Future<bool> login(String email, String password) async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      final data = await _api.post(
        '/api/auth/login',
        data: {'email': email.trim(), 'password': password},
        skipAutoRefresh: true,
      );
      final user = AppUser.fromJson(
        Map<String, dynamic>.from(data['user'] as Map),
      );
      if (!user.isSenior) {
        await _rejectNonSenior();
        return false;
      }
      state = AuthState(user: user, isBootstrapping: false);
      if (!user.mustChangePassword) {
        await ref.read(socketServiceProvider).connect();
      }
      return true;
    } on ApiException catch (e) {
      state = state.copyWith(isBusy: false, error: e.detailedMessage);
      return false;
    } catch (_) {
      state = state.copyWith(
        isBusy: false,
        error: 'Unable to sign in right now. Please try again.',
      );
      return false;
    }
  }

  Future<bool> changePassword(
    String currentPassword,
    String newPassword,
    String confirmPassword,
  ) async {
    state = state.copyWith(isBusy: true, clearError: true);
    try {
      final data = await _api.post(
        '/api/auth/change-password',
        data: {
          'currentPassword': currentPassword,
          'newPassword': newPassword,
          'confirmNewPassword': confirmPassword,
        },
      );
      final user = AppUser.fromJson(
        Map<String, dynamic>.from(data['user'] as Map),
      );
      state = AuthState(user: user, isBootstrapping: false);
      await ref.read(socketServiceProvider).connect();
      return true;
    } on ApiException catch (e) {
      state = state.copyWith(isBusy: false, error: e.detailedMessage);
      return false;
    } catch (_) {
      state = state.copyWith(
        isBusy: false,
        error: 'Failed to update password. Please try again.',
      );
      return false;
    }
  }

  Future<void> logout() async {
    state = state.copyWith(isBusy: true);
    try {
      await _api.post('/api/auth/logout', skipAutoRefresh: true);
    } catch (_) {
      // Clear local session regardless of network error
    }
    await _api.clearCookies();
    ref.read(socketServiceProvider).disconnect();
    state = const AuthState(isBootstrapping: false);
  }

  void clearError() {
    state = state.copyWith(clearError: true);
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
