class AppConfig {
  AppConfig._();

  static const String appName = 'adultHOOD';

  static const String _rawApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://adulthood-api.onrender.com',
  );

  static String get apiBaseUrl {
    var url = _rawApiBaseUrl.trim();
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    return url;
  }

  static const int identityPhotoMaxBytes = 350000;
  static const int documentMaxBytes = 1500000;
}
