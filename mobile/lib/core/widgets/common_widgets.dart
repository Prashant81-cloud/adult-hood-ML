import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../i18n/app_translator.dart';
import '../theme/app_theme.dart';

enum PillTone { neutral, primary, success, warning, danger, info }

class StatusPill extends ConsumerWidget {
  const StatusPill({
    super.key,
    required this.label,
    this.tone = PillTone.neutral,
  });

  final String label;
  final PillTone tone;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    final (bg, fg) = switch (tone) {
      PillTone.primary => (AppColors.primarySoft, AppColors.primary),
      PillTone.success => (AppColors.successSoft, AppColors.success),
      PillTone.warning => (AppColors.warningSoft, AppColors.warning),
      PillTone.danger => (AppColors.destructiveSoft, AppColors.destructive),
      PillTone.info => (AppColors.infoSoft, AppColors.info),
      PillTone.neutral => (AppColors.surfaceMuted, AppColors.textMuted),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        t(label),
        style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w700),
      ),
    );
  }
}

class MessageBanner extends ConsumerWidget {
  const MessageBanner.error(this.message, {super.key}) : isError = true;
  const MessageBanner.success(this.message, {super.key}) : isError = false;

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: isError ? AppColors.destructiveSoft : AppColors.successSoft,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isError
              ? AppColors.destructive.withValues(alpha: 0.35)
              : AppColors.primary.withValues(alpha: 0.3),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            isError ? Icons.error_outline : Icons.check_circle_outline,
            size: 20,
            color: isError ? AppColors.destructive : AppColors.success,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              t(message),
              style: TextStyle(
                color: isError ? AppColors.destructive : AppColors.success,
                fontSize: 14,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class SectionHeader extends ConsumerWidget {
  const SectionHeader({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: AppColors.primary, size: 26),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(t(title), style: Theme.of(context).textTheme.titleLarge),
              if (subtitle != null) ...[
                const SizedBox(height: 2),
                Text(t(subtitle!), style: Theme.of(context).textTheme.bodySmall),
              ],
            ],
          ),
        ),
        ?trailing,
      ],
    );
  }
}

class EmptyStateCard extends ConsumerWidget {
  const EmptyStateCard({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Icon(icon, size: 36, color: AppColors.textMuted),
            const SizedBox(height: 10),
            Text(
              t(title),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 4),
              Text(
                t(subtitle!),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class LoadingCard extends ConsumerWidget {
  const LoadingCard({super.key, this.message = 'Loading...'});

  final String message;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const SizedBox(
              height: 20,
              width: 20,
              child: CircularProgressIndicator(strokeWidth: 2.5),
            ),
            const SizedBox(width: 12),
            Text(t(message), style: Theme.of(context).textTheme.bodyMedium),
          ],
        ),
      ),
    );
  }
}

class DisclaimerBox extends ConsumerWidget {
  const DisclaimerBox(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(appTranslatorProvider);
    final t = ref.read(appTranslatorProvider.notifier).tr;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surfaceMuted,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Text(
        t(text),
        style: const TextStyle(fontSize: 12.5, color: AppColors.textMuted),
      ),
    );
  }
}

PillTone toneForStatus(String status) {
  switch (status) {
    case 'resolved':
    case 'completed':
    case 'verified':
    case 'checked_in':
    case 'may_apply':
    case 'assistance_provided':
      return PillTone.success;
    case 'triggered':
    case 'rejected':
    case 'cancelled':
    case 'missed':
    case 'escalated':
    case 'unwell':
      return PillTone.danger;
    case 'pending':
    case 'under_review':
    case 'documents_pending':
    case 'open':
    case 'attention_needed':
    case 'awaiting_partner_integration':
    case 'under_investigation':
      return PillTone.warning;
    case 'assigned':
    case 'accepted':
    case 'responding':
    case 'in_progress':
    case 'scheduled':
    case 'provider_assigned':
    case 'assistance_assigned':
    case 'application_in_progress':
    case 'submitted_by_user':
    case 'action_taken':
      return PillTone.info;
    default:
      return PillTone.neutral;
  }
}

class VoiceHighlightBox extends StatefulWidget {
  const VoiceHighlightBox({
    super.key,
    required this.active,
    required this.child,
    this.borderRadius = 14,
  });

  final bool active;
  final Widget child;
  final double borderRadius;

  @override
  State<VoiceHighlightBox> createState() => _VoiceHighlightBoxState();
}

class _VoiceHighlightBoxState extends State<VoiceHighlightBox> {
  @override
  void didUpdateWidget(covariant VoiceHighlightBox oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.active && !oldWidget.active) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        Scrollable.ensureVisible(
          context,
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeOut,
          alignment: 0.35,
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      padding: widget.active ? const EdgeInsets.all(4) : EdgeInsets.zero,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.borderRadius),
        border: widget.active
            ? Border.all(color: AppColors.primary, width: 2.5)
            : Border.all(color: Colors.transparent, width: 0),
        color: widget.active
            ? AppColors.primarySoft.withValues(alpha: 0.45)
            : Colors.transparent,
      ),
      child: widget.child,
    );
  }
}

