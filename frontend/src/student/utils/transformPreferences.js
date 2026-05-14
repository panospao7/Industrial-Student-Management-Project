/**
 * Transform student preferences API response to the shape expected by
 * StudentSelectionsView (same as StudentDetailsModal modules section).
 *
 * Mapping (from StudentDetailsModal / StudentArchiveController):
 * - category 'mandatory' → OPTIONAL
 * - category 'extra' → REPLACEMENT_OPTIONAL (FALLBACK)
 * - core modules → CORE
 */
export function transformPreferencesToStudentDetails(preferencesResponse) {
  const tracks = preferencesResponse?.data || [];
  const meta = preferencesResponse?.meta || {};

  // Get tracks with student preference (draft or submitted), sorted by track_rank
  const prefTracks = tracks
    .filter((t) => t.student_preference)
    .sort((a, b) => (a.student_preference?.track_rank ?? 99) - (b.student_preference?.track_rank ?? 99));

  const primaryTrack = prefTracks[0];
  const secondaryTrack = prefTracks[1] || null;

  if (!primaryTrack) {
    return {
      track: null,
      track_color: null,
      secondary_track: null,
      details: { modules: [] },
      meta: { selection_window: meta.selection_window },
    };
  }

  const modules = [];

  // Common modules (COMMON_ALL) - always shown in both primary and secondary tabs, not counted in numerics
  const commonModules = preferencesResponse?.common_modules || [];
  commonModules.forEach((m) => {
    modules.push({
      code: m.module_code,
      name: m.module_name,
      credits: m.credits,
      primary_track_type: 'COMMON',
      secondary_track_type: 'COMMON', // Show in both tabs - common to all tracks
      type: 'COMMON',
    });
  });

  // Helper: category → type (mandatory = main picks → OPTIONAL, extra = backup → REPLACEMENT_OPTIONAL)
  // When category is missing, infer from position: first mandatoryCount = OPTIONAL, rest = REPLACEMENT_OPTIONAL
  const categoryToType = (cat, index, mandatoryCount) => {
    if (cat === 'mandatory') return 'OPTIONAL';
    if (cat === 'extra') return 'REPLACEMENT_OPTIONAL';
    if (mandatoryCount != null && index != null) return index < mandatoryCount ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL';
    return 'REPLACEMENT_OPTIONAL';
  };

  // Primary track modules
  const primaryCore = (primaryTrack.core_modules || []).map((m) => ({
    code: m.module_code,
    name: m.module_name,
    credits: m.credits,
    primary_track_type: 'CORE',
    secondary_track_type: null,
    type: 'CORE',
  }));
  modules.push(...primaryCore);

  const primaryMandatoryCount = primaryTrack.optional_requirement?.mandatory_count ?? 0;
  const primaryPrefModules = (primaryTrack.student_preference?.modules || [])
    .sort((a, b) => (a.preference_rank ?? 0) - (b.preference_rank ?? 0));
  const primaryOptionalsMap = new Map(
    (primaryTrack.optional_modules || []).map((m) => [String(m.module_id), m])
  );
  primaryPrefModules.forEach((pref, idx) => {
    const mod = primaryOptionalsMap.get(String(pref.module_id));
    if (mod) {
      const type = categoryToType(pref.category, idx, primaryMandatoryCount);
      modules.push({
        code: mod.module_code,
        name: mod.module_name,
        credits: mod.credits,
        primary_track_type: type,
        secondary_track_type: null,
        type,
      });
    }
  });

  // Secondary track modules
  if (secondaryTrack) {
    const secondaryCore = (secondaryTrack.core_modules || []).map((m) => ({
      code: m.module_code,
      name: m.module_name,
      credits: m.credits,
      primary_track_type: null,
      secondary_track_type: 'CORE',
      type: 'CORE',
    }));
    modules.push(...secondaryCore);

    const secondaryMandatoryCount = secondaryTrack.optional_requirement?.mandatory_count ?? 0;
    const secondaryPrefModules = (secondaryTrack.student_preference?.modules || [])
      .sort((a, b) => (a.preference_rank ?? 0) - (b.preference_rank ?? 0));
    const secondaryOptionalsMap = new Map(
      (secondaryTrack.optional_modules || []).map((m) => [String(m.module_id), m])
    );
    secondaryPrefModules.forEach((pref, idx) => {
      const mod = secondaryOptionalsMap.get(String(pref.module_id));
      if (mod) {
        const type = categoryToType(pref.category, idx, secondaryMandatoryCount);
        modules.push({
          code: mod.module_code,
          name: mod.module_name,
          credits: mod.credits,
          primary_track_type: null,
          secondary_track_type: type,
          type,
        });
      }
    });
  }

  return {
    track: primaryTrack.track_name,
    track_color: primaryTrack.color_hex || null,
    secondary_track: secondaryTrack
      ? { name: secondaryTrack.track_name, color: secondaryTrack.color_hex }
      : null,
    details: { modules },
    meta: { selection_window: meta.selection_window },
  };
}
