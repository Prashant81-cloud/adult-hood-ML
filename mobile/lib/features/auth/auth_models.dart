class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.status,
    required this.preferredLanguage,
    required this.mustChangePassword,
  });

  final String id;
  final String name;
  final String email;
  final String role;
  final String status;
  final String preferredLanguage;
  final bool mustChangePassword;

  bool get isSenior => role == 'senior';

  factory AppUser.fromJson(Map<String, dynamic> json) {
    return AppUser(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      role: json['role']?.toString() ?? '',
      status: json['status']?.toString() ?? 'active',
      preferredLanguage: json['preferredLanguage']?.toString() ?? 'en',
      mustChangePassword: json['mustChangePassword'] == true,
    );
  }
}

class AuthState {
  const AuthState({
    this.user,
    this.isBootstrapping = true,
    this.isBusy = false,
    this.error,
  });

  final AppUser? user;
  final bool isBootstrapping;
  final bool isBusy;
  final String? error;

  bool get isAuthenticated => user != null && user!.isSenior;

  AuthState copyWith({
    AppUser? user,
    bool clearUser = false,
    bool? isBootstrapping,
    bool? isBusy,
    String? error,
    bool clearError = false,
  }) {
    return AuthState(
      user: clearUser ? null : (user ?? this.user),
      isBootstrapping: isBootstrapping ?? this.isBootstrapping,
      isBusy: isBusy ?? this.isBusy,
      error: clearError ? null : (error ?? this.error),
    );
  }
}
