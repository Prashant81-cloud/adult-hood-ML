import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

class AppColors {
  AppColors._();

  // Warm terracotta / burnt-orange primary palette (exact screenshot vibe)
  static const Color primary = Color(0xFFDF7E45);
  static const Color primaryLight = Color(0xFFEE9B61);
  static const Color primarySoft = Color(0xFFFDEEE3);

  // Flame gradient accents
  static const Color flameStart = Color(0xFFF29D56);
  static const Color flameEnd = Color(0xFFDC7238);
  static const Color flameSoft = Color(0xFFFDF0E6);
  static const Color flameGlow = Color(0xFFF8EBDD);

  // Soft alabaster / warm linen surfaces
  static const Color background = Color(0xFFFBF8F3);
  static const Color backgroundWash = Color(0xFFF6EADE);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceMuted = Color(0xFFF5EFE7);
  static const Color border = Color(0xFFF0E9DF);
  static const Color dashedBorder = Color(0xFFC9C0B5);

  // Ink / Typography
  static const Color textPrimary = Color(0xFF1C1917);
  static const Color textMuted = Color(0xFF8C847B);

  // Semantic accents (soft, harmonious with warm palette)
  static const Color destructive = Color(0xFFC94A38);
  static const Color destructiveSoft = Color(0xFFFDECE9);
  static const Color warning = Color(0xFFA86418);
  static const Color warningSoft = Color(0xFFFEF3DF);
  static const Color success = Color(0xFF2E7D5B);
  static const Color successSoft = Color(0xFFE7F5EE);
  static const Color info = Color(0xFF3B74D6);
  static const Color infoSoft = Color(0xFFEAF2FD);
  static const Color lavenderSoft = Color(0xFFF2EEF9);
  static const Color lavender = Color(0xFF6A4FB0);
  static const Color peachPill = Color(0xFFECA87A);

  static const LinearGradient flameGradient = LinearGradient(
    colors: [flameStart, flameEnd],
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
  );

  static const LinearGradient flameVerticalGradient = LinearGradient(
    colors: [Color(0xFFF5A95C), Color(0xFFD96E35)],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const LinearGradient topWashGradient = LinearGradient(
    colors: [backgroundWash, background],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const List<BoxShadow> softCardShadow = [
    BoxShadow(
      color: Color(0x0A5C4026),
      blurRadius: 20,
      offset: Offset(0, 6),
    ),
    BoxShadow(
      color: Color(0x055C4026),
      blurRadius: 4,
      offset: Offset(0, 1),
    ),
  ];

  static const List<BoxShadow> floatingDockShadow = [
    BoxShadow(
      color: Color(0x165C4026),
      blurRadius: 26,
      offset: Offset(0, 10),
    ),
    BoxShadow(
      color: Color(0x085C4026),
      blurRadius: 6,
      offset: Offset(0, 2),
    ),
  ];
}

class AppTheme {
  AppTheme._();

  static ThemeData get light {
    final fontFamily = GoogleFonts.plusJakartaSans().fontFamily;
    final baseText = ThemeData.light().textTheme.apply(
      fontFamily: fontFamily,
      bodyColor: AppColors.textPrimary,
      displayColor: AppColors.textPrimary,
    );

    final colorScheme = ColorScheme.fromSeed(
      seedColor: AppColors.primary,
      primary: AppColors.primary,
      onPrimary: Colors.white,
      secondary: AppColors.flameEnd,
      onSecondary: Colors.white,
      surface: AppColors.surface,
      onSurface: AppColors.textPrimary,
      error: AppColors.destructive,
      onError: Colors.white,
      brightness: Brightness.light,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AppColors.background,
      fontFamily: fontFamily,
      textTheme: baseText.copyWith(
        headlineMedium: baseText.headlineMedium?.copyWith(
          fontSize: 27,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
          letterSpacing: -0.6,
          height: 1.2,
        ),
        titleLarge: baseText.titleLarge?.copyWith(
          fontSize: 20,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
          letterSpacing: -0.35,
        ),
        titleMedium: baseText.titleMedium?.copyWith(
          fontSize: 16.5,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
          letterSpacing: -0.2,
        ),
        bodyLarge: baseText.bodyLarge?.copyWith(
          fontSize: 15.5,
          color: AppColors.textPrimary,
        ),
        bodyMedium: baseText.bodyMedium?.copyWith(
          fontSize: 14.5,
          color: AppColors.textPrimary,
        ),
        bodySmall: baseText.bodySmall?.copyWith(
          fontSize: 13,
          color: AppColors.textMuted,
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.background,
        foregroundColor: AppColors.textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.plusJakartaSans(
          color: AppColors.textPrimary,
          fontSize: 20,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: AppColors.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shadowColor: const Color(0x105C4026),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: const BorderSide(color: AppColors.border, width: 0.8),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surface,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 18,
          vertical: 15,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppColors.primary, width: 1.6),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: AppColors.destructive),
        ),
        labelStyle: GoogleFonts.plusJakartaSans(
          color: AppColors.textMuted,
          fontSize: 14.5,
          fontWeight: FontWeight.w500,
        ),
        hintStyle: GoogleFonts.plusJakartaSans(
          color: const Color(0xFFB1A99F),
          fontSize: 14.5,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 52),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          textStyle: GoogleFonts.plusJakartaSans(
            fontSize: 15.5,
            fontWeight: FontWeight.w700,
            letterSpacing: -0.1,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
          ),
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.textPrimary,
          backgroundColor: AppColors.surface,
          minimumSize: const Size(0, 46),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          side: const BorderSide(color: AppColors.border),
          textStyle: GoogleFonts.plusJakartaSans(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.primary,
          textStyle: GoogleFonts.plusJakartaSans(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: AppColors.primary,
        unselectedLabelColor: AppColors.textMuted,
        indicatorColor: AppColors.primary,
        dividerColor: AppColors.border,
        labelStyle: GoogleFonts.plusJakartaSans(
          fontSize: 14,
          fontWeight: FontWeight.w700,
        ),
        unselectedLabelStyle: GoogleFonts.plusJakartaSans(
          fontSize: 14,
          fontWeight: FontWeight.w500,
        ),
      ),
    );
  }
}
