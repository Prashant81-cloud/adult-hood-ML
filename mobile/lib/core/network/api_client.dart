import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
import 'package:path_provider/path_provider.dart';

import '../config/app_config.dart';

class ApiException implements Exception {
  ApiException({
    required this.statusCode,
    required this.message,
    this.code,
    this.fieldErrors = const {},
  });

  final int statusCode;
  final String message;
  final String? code;
  final Map<String, List<String>> fieldErrors;

  String get detailedMessage {
    if (fieldErrors.isEmpty) return message;
    final details = fieldErrors.entries
        .expand((e) => e.value)
        .take(4)
        .join(' ');
    return details.isEmpty ? message : details;
  }

  @override
  String toString() => detailedMessage;
}

class ApiClient {
  ApiClient._(this.dio, this.cookieJar);

  final Dio dio;
  final CookieJar cookieJar;
  Future<bool>? _inFlightRefresh;

  static const Set<String> _skipRefreshPaths = {
    '/api/auth/login',
    '/api/auth/refresh',
    '/api/auth/logout',
  };

  static Future<ApiClient> create() async {
    CookieJar cookieJar;
    try {
      final dir = await getApplicationSupportDirectory();
      final cookieDir = Directory('${dir.path}/cookies');
      if (!cookieDir.existsSync()) {
        cookieDir.createSync(recursive: true);
      }
      cookieJar = PersistCookieJar(storage: FileStorage(cookieDir.path));
    } catch (_) {
      cookieJar = CookieJar();
    }

    final dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: const Duration(seconds: 30),
        receiveTimeout: const Duration(seconds: 45),
        sendTimeout: const Duration(seconds: 45),
        headers: const {'Accept': 'application/json'},
        validateStatus: (status) => status != null && status < 500,
      ),
    );

    dio.interceptors.add(CookieManager(cookieJar));
    return ApiClient._(dio, cookieJar);
  }

  Future<bool> hasAnyAuthCookie() async {
    final cookies = await cookieJar.loadForRequest(
      Uri.parse(AppConfig.apiBaseUrl),
    );
    return cookies.isNotEmpty;
  }

  Future<void> clearCookies() async {
    await cookieJar.deleteAll();
  }

  Future<bool> _attemptRefresh() {
    if (_inFlightRefresh != null) {
      return _inFlightRefresh!;
    }
    final completer = Completer<bool>();
    _inFlightRefresh = completer.future;

    () async {
      try {
        final response = await dio.post<dynamic>('/api/auth/refresh');
        final ok = response.statusCode != null &&
            response.statusCode! >= 200 &&
            response.statusCode! < 300;
        completer.complete(ok);
      } catch (_) {
        completer.complete(false);
      } finally {
        _inFlightRefresh = null;
      }
    }();

    return completer.future;
  }

  Future<Map<String, dynamic>> _requestJson(
    String method,
    String path, {
    Object? data,
    Map<String, dynamic>? queryParameters,
    bool skipAutoRefresh = false,
  }) async {
    Future<Response<dynamic>> perform() {
      return dio.request<dynamic>(
        path,
        data: data,
        queryParameters: queryParameters,
        options: Options(
          method: method,
          contentType: data != null ? Headers.jsonContentType : null,
        ),
      );
    }

    Response<dynamic> response;
    try {
      response = await perform();
    } on DioException catch (e) {
      throw _mapDioException(e);
    }

    if (response.statusCode == 401 &&
        !skipAutoRefresh &&
        !_skipRefreshPaths.contains(path)) {
      final refreshed = await _attemptRefresh();
      if (refreshed) {
        try {
          response = await perform();
        } on DioException catch (e) {
          throw _mapDioException(e);
        }
      }
    }

    final status = response.statusCode ?? 500;
    final raw = response.data;
    final map = raw is Map<String, dynamic>
        ? raw
        : (raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{});

    if (status < 200 || status >= 300 || map['success'] != true) {
      final errorsMap = <String, List<String>>{};
      final rawErrors = map['errors'];
      if (rawErrors is Map) {
        rawErrors.forEach((key, value) {
          if (value is List) {
            errorsMap[key.toString()] = value.map((e) => e.toString()).toList();
          }
        });
      }
      throw ApiException(
        statusCode: status,
        message: map['message']?.toString() ?? 'Request failed ($status)',
        code: map['code']?.toString(),
        fieldErrors: errorsMap,
      );
    }

    final payload = map['data'];
    if (payload is Map<String, dynamic>) return payload;
    if (payload is Map) return Map<String, dynamic>.from(payload);
    return <String, dynamic>{'value': payload};
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    bool skipAutoRefresh = false,
  }) =>
      _requestJson(
        'GET',
        path,
        queryParameters: queryParameters,
        skipAutoRefresh: skipAutoRefresh,
      );

  Future<Map<String, dynamic>> post(
    String path, {
    Object? data,
    bool skipAutoRefresh = false,
  }) =>
      _requestJson('POST', path, data: data, skipAutoRefresh: skipAutoRefresh);

  Future<Map<String, dynamic>> put(
    String path, {
    Object? data,
    bool skipAutoRefresh = false,
  }) =>
      _requestJson('PUT', path, data: data, skipAutoRefresh: skipAutoRefresh);

  Future<Map<String, dynamic>> patch(
    String path, {
    Object? data,
    bool skipAutoRefresh = false,
  }) =>
      _requestJson('PATCH', path, data: data, skipAutoRefresh: skipAutoRefresh);

  Future<Map<String, dynamic>> delete(
    String path, {
    bool skipAutoRefresh = false,
  }) =>
      _requestJson('DELETE', path, skipAutoRefresh: skipAutoRefresh);

  Future<Uint8List> getBytes(String path) async {
    Future<Response<List<int>>> perform() {
      return dio.get<List<int>>(
        path,
        options: Options(responseType: ResponseType.bytes),
      );
    }

    try {
      var response = await perform();
      if (response.statusCode == 401) {
        final refreshed = await _attemptRefresh();
        if (refreshed) {
          response = await perform();
        }
      }
      final status = response.statusCode ?? 500;
      if (status < 200 || status >= 300 || response.data == null) {
        throw ApiException(
          statusCode: status,
          message: 'Unable to download document ($status)',
        );
      }
      return Uint8List.fromList(response.data!);
    } on DioException catch (e) {
      throw _mapDioException(e);
    }
  }

  ApiException _mapDioException(DioException e) {
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.receiveTimeout ||
        e.type == DioExceptionType.sendTimeout) {
      return ApiException(
        statusCode: 408,
        message:
            'The server is waking up or taking too long. Please try again in a moment.',
        code: 'TIMEOUT',
      );
    }
    if (e.type == DioExceptionType.connectionError) {
      return ApiException(
        statusCode: 0,
        message: 'Could not reach the server. Check your internet connection.',
        code: 'NETWORK_ERROR',
      );
    }
    final status = e.response?.statusCode ?? 500;
    final raw = e.response?.data;
    final map = raw is Map<String, dynamic>
        ? raw
        : (raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{});
    final serverMessage = map['message']?.toString().trim();
    final serverCode = map['code']?.toString();

    return ApiException(
      statusCode: status,
      message: (serverMessage != null && serverMessage.isNotEmpty)
          ? serverMessage
          : (status >= 500
              ? 'The server ran into a temporary issue. Please try again in a moment.'
              : 'Could not complete request. Please try again.'),
      code: serverCode,
    );
  }
}
