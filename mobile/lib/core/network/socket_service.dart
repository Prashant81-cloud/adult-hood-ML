import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

import '../config/app_config.dart';
import 'api_client.dart';

class SocketEvent {
  SocketEvent(this.name, this.payload);

  final String name;
  final Map<String, dynamic> payload;
}

class SocketService {
  SocketService(this._apiClient);

  final ApiClient _apiClient;
  io.Socket? _socket;
  bool _disposed = false;

  final _eventsController = StreamController<SocketEvent>.broadcast();
  Stream<SocketEvent> get events => _eventsController.stream;

  final _connectedController = StreamController<bool>.broadcast();
  Stream<bool> get connectionState => _connectedController.stream;
  bool isConnected = false;

  Future<void> connect() async {
    if (_disposed) return;
    disconnect();

    String? token;
    try {
      final data = await _apiClient.get('/api/auth/socket-token');
      token = data['token']?.toString();
    } catch (_) {
      token = null;
    }

    if (_disposed || token == null || token.isEmpty) {
      return;
    }

    final socket = io.io(
      AppConfig.apiBaseUrl,
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': token})
          .enableReconnection()
          .setReconnectionAttempts(10)
          .setReconnectionDelay(2000)
          .disableAutoConnect()
          .build(),
    );

    socket.onConnect((_) {
      isConnected = true;
      if (!_connectedController.isClosed) _connectedController.add(true);
    });

    socket.onDisconnect((_) {
      isConnected = false;
      if (!_connectedController.isClosed) _connectedController.add(false);
    });

    socket.onConnectError((_) {
      isConnected = false;
      if (!_connectedController.isClosed) _connectedController.add(false);
    });

    const eventNames = [
      'emergency:created',
      'emergency:assigned',
      'emergency:updated',
      'emergency:notification',
      'wellness:escalation_created',
      'wellness:escalation_updated',
      'wellness:notification',
      'service:created',
      'service:assigned',
      'service:updated',
      'safety_report:updated',
      'community:notification',
      'notification:new',
    ];

    for (final name in eventNames) {
      socket.on(name, (data) {
        if (_eventsController.isClosed) return;
        final map = data is Map<String, dynamic>
            ? data
            : (data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{});
        _eventsController.add(SocketEvent(name, map));
      });
    }

    _socket = socket;
    socket.connect();
  }

  void disconnect() {
    _socket?.dispose();
    _socket = null;
    isConnected = false;
    if (!_connectedController.isClosed) _connectedController.add(false);
  }

  void dispose() {
    _disposed = true;
    disconnect();
    _eventsController.close();
    _connectedController.close();
  }
}
