import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers/app_providers.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/formatters.dart';
import '../../core/widgets/common_widgets.dart';

class NotificationsState {
  const NotificationsState({
    this.items = const [],
    this.unreadCount = 0,
    this.isLoading = false,
  });

  final List<Map<String, dynamic>> items;
  final int unreadCount;
  final bool isLoading;
}

class NotificationsController extends Notifier<NotificationsState> {
  StreamSubscription<dynamic>? _socketSub;

  @override
  NotificationsState build() {
    _socketSub?.cancel();
    _socketSub = ref.read(socketServiceProvider).events.listen((event) {
      if (event.name == 'notification:new') {
        final item = event.payload;
        final id = item['id']?.toString();
        if (id == null || state.items.any((n) => n['id']?.toString() == id)) {
          return;
        }
        final unreadAdd = item['read'] == true ? 0 : 1;
        state = NotificationsState(
          items: [item, ...state.items].take(30).toList(),
          unreadCount: state.unreadCount + unreadAdd,
        );
      }
    });
    ref.onDispose(() => _socketSub?.cancel());
    Future.microtask(load);
    return const NotificationsState(isLoading: true);
  }

  Future<void> load() async {
    try {
      final data = await ref.read(apiClientProvider).get(
            '/api/notifications',
            queryParameters: {'limit': 30},
          );
      final list = (data['notifications'] as List<dynamic>? ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      state = NotificationsState(
        items: list,
        unreadCount: (data['unreadCount'] as num?)?.toInt() ?? 0,
      );
    } catch (_) {
      state = NotificationsState(
        items: state.items,
        unreadCount: state.unreadCount,
      );
    }
  }

  Future<void> markRead(String id) async {
    try {
      await ref.read(apiClientProvider).patch('/api/notifications/$id/read');
      await load();
    } catch (_) {}
  }

  Future<void> markAllRead() async {
    try {
      await ref.read(apiClientProvider).patch('/api/notifications/read-all');
      await load();
    } catch (_) {}
  }
}

final notificationsProvider =
    NotifierProvider<NotificationsController, NotificationsState>(
  NotificationsController.new,
);

class NotificationBellButton extends ConsumerWidget {
  const NotificationBellButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(notificationsProvider);
    return IconButton(
      tooltip: 'Notifications',
      onPressed: () {
        showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => const _NotificationsSheet(),
        );
      },
      icon: Badge(
        isLabelVisible: state.unreadCount > 0,
        label: Text(
          state.unreadCount > 99 ? '99+' : '${state.unreadCount}',
        ),
        backgroundColor: AppColors.destructive,
        child: const Icon(Icons.notifications_outlined),
      ),
    );
  }
}

class _NotificationsSheet extends ConsumerStatefulWidget {
  const _NotificationsSheet();

  @override
  ConsumerState<_NotificationsSheet> createState() =>
      _NotificationsSheetState();
}

class _NotificationsSheetState extends ConsumerState<_NotificationsSheet> {
  bool _unreadOnly = false;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(notificationsProvider);
    final visible = _unreadOnly
        ? state.items.where((n) => n['read'] != true).toList()
        : state.items;

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.65,
      maxChildSize: 0.9,
      minChildSize: 0.4,
      builder: (_, scrollCtrl) => Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Row(
              children: [
                Text(
                  'Notifications',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const Spacer(),
                TextButton(
                  onPressed: () => setState(() => _unreadOnly = !_unreadOnly),
                  child: Text(_unreadOnly ? 'Show all' : 'Unread only'),
                ),
                if (state.unreadCount > 0)
                  TextButton(
                    onPressed: () =>
                        ref.read(notificationsProvider.notifier).markAllRead(),
                    child: const Text('Mark all'),
                  ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: state.isLoading && state.items.isEmpty
                ? const Padding(
                    padding: EdgeInsets.all(16),
                    child: LoadingCard(message: 'Loading notifications...'),
                  )
                : visible.isEmpty
                    ? Center(
                        child: Text(
                          _unreadOnly
                              ? 'No unread notifications.'
                              : 'No notifications yet.',
                          style: const TextStyle(color: AppColors.textMuted),
                        ),
                      )
                    : ListView.separated(
                        controller: scrollCtrl,
                        padding: const EdgeInsets.all(12),
                        itemCount: visible.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (_, idx) {
                          final item = visible[idx];
                          final read = item['read'] == true;
                          return Card(
                            color: read
                                ? AppColors.surface
                                : AppColors.primarySoft.withValues(alpha: 0.55),
                            child: ListTile(
                              title: Text(
                                item['title']?.toString() ?? '',
                                style: TextStyle(
                                  fontWeight:
                                      read ? FontWeight.w500 : FontWeight.w700,
                                ),
                              ),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const SizedBox(height: 2),
                                  Text(item['message']?.toString() ?? ''),
                                  const SizedBox(height: 4),
                                  Text(
                                    formatIsoDateTime(
                                      item['createdAt']?.toString(),
                                    ),
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                              trailing: read
                                  ? null
                                  : IconButton(
                                      icon: const Icon(
                                        Icons.check_circle_outline,
                                        color: AppColors.primary,
                                      ),
                                      tooltip: 'Mark as read',
                                      onPressed: () => ref
                                          .read(notificationsProvider.notifier)
                                          .markRead(item['id'].toString()),
                                    ),
                            ),
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}
