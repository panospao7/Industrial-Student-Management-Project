/**
 * Semester transform — uses backend enum values directly.
 * Valid values: 'SEMESTER_1', 'SEMESTER_2', 'FLEXIBLE', 'FULL_YEAR'
 */
const VALID_SEMESTERS = ['SEMESTER_1', 'SEMESTER_2', 'FLEXIBLE', 'FULL_YEAR'];

export const transformSemester = (semester) => {
    return VALID_SEMESTERS.includes(semester) ? semester : 'FLEXIBLE';
};

export const transformSemesterFromBackend = (semester) => {
    return VALID_SEMESTERS.includes(semester) ? semester : 'SEMESTER_1';
};

export const getColorHex = (colorName) => {
    const colorMap = {
        'red': '#ef4444',
        'blue': '#3b82f6',
        'green': '#10b981',
        'yellow': '#eab308',
        'purple': '#a855f7',
        'pascal-red': '#dc2626',
        'pascal-blue': '#2563eb',
        'pascal-green': '#059669',
        'pascal-yellow': '#ca8a04',
        'pascal-purple': '#9333ea'
    };
    return colorMap[colorName] || '#3b82f6';
};

export const getColorName = (hex) => {
    const colorMap = {
        '#ef4444': 'red',
        '#3b82f6': 'blue',
        '#10b981': 'green',
        '#eab308': 'yellow',
        '#a855f7': 'purple',
        '#dc2626': 'pascal-red',
        '#2563eb': 'pascal-blue',
        '#059669': 'pascal-green',
        '#ca8a04': 'pascal-yellow',
        '#9333ea': 'pascal-purple'
    };
    return colorMap[hex] || 'blue';
};

export const transformTrack = (backendTrack) => {
    const coreCount = backendTrack.core_modules?.length || 0;
    const optionalCount = backendTrack.optional_modules?.length || 0;

    const coreModuleIds = backendTrack.core_modules?.map(m => m.module_id) || [];
    const optionalModuleIds = backendTrack.optional_modules?.map(m => m.module_id) || [];

    const selectionRule = backendTrack.selection_rules?.find(r => r.selection_group === 1);
    const optionalModulesMinRequired = selectionRule?.min_required || null;

    return {
        id: backendTrack.track_id,
        code: backendTrack.track_code,
        name: backendTrack.track_name,
        description: backendTrack.description || '',
        modules: coreCount + optionalCount,
        studentsEnrolled: null,
        status: backendTrack.is_active ? 'published' : 'draft',
        coreColor: backendTrack.color_hex || '#3b82f6',
        optionalColor: backendTrack.color_hex || '#3b82f6',
        coreModuleIds: coreModuleIds,
        optionalModuleIds: optionalModuleIds,
        optionalModulesMinRequired: optionalModulesMinRequired,
    };
};

export const transformModule = (backendModule, availableTracks = []) => {
    let moduleTracks = [];

    if (backendModule.is_common_all) {
        moduleTracks = ['Common to All'];
    } else if (backendModule.assigned_track_ids && backendModule.assigned_track_ids.length > 0) {
        const trackNames = availableTracks.length > 0
            ? availableTracks.reduce((acc, track) => {
                if (backendModule.assigned_track_ids.includes(track.id)) {
                    acc.push(track.name);
                }
                return acc;
            }, [])
            : [];
        moduleTracks = trackNames;
    } else {
        moduleTracks = [];
    }

    return {
        id: backendModule.module_id,
        code: backendModule.module_code,
        name: backendModule.module_name,
        description: backendModule.description || '',
        tracks: moduleTracks,
        credits: backendModule.credits || 10,
        studentsEnrolled: null,
        semester: transformSemesterFromBackend(backendModule.semester),
        minParticipants: backendModule.min_capacity || 7,
        status: backendModule.is_active ? 'published' : 'draft',
        isCommonAll: backendModule.is_common_all || false
    };
};

export const transformTrackDataForBackend = (trackData) => {
    return {
        track_name: trackData.name,
        track_code: trackData.code,
        description: trackData.description || '',
        color_hex: getColorHex(trackData.coreColor) || '#3b82f6',
        is_active: trackData.status === 'published',
        coreModuleIds: trackData.coreModuleIds || [],
        optionalModuleIds: trackData.optionalModuleIds || [],
        optionalModulesMinRequired: trackData.optionalModulesMinRequired || null,
    };
};

export const getTrackIdsFromNames = (trackNames, tracksData) => {
    if (!trackNames || !Array.isArray(trackNames) || !tracksData) {
        return [];
    }
    const filteredNames = trackNames.filter(name => name !== 'Common to All');
    if (filteredNames.length === 0) {
        return [];
    }
    return tracksData
        .filter(track => filteredNames.includes(track.name))
        .map(track => track.id);
};

export const transformModuleDataForBackend = (moduleData, tracksData) => {
    const trackIds = getTrackIdsFromNames(moduleData.tracks, tracksData);
    const allTrackIds = tracksData ? tracksData.map(t => t.id) : [];
    const selectedTrackIds = trackIds.filter(id => id !== null && id !== undefined);
    const hasAllTracks = allTrackIds.length > 0 &&
        selectedTrackIds.length === allTrackIds.length &&
        allTrackIds.every(id => selectedTrackIds.includes(id));

    return {
        module_code: moduleData.code,
        module_name: moduleData.name,
        description: moduleData.description || '',
        credits: moduleData.credits || 10,
        min_capacity: moduleData.minParticipants || 0,
        semester: transformSemester(moduleData.semester),
        is_active: moduleData.status === 'published',
        isCommonAll: moduleData.isCommonAll || (moduleData.tracks && moduleData.tracks.includes('Common to All')) || false,
        allTracks: hasAllTracks && !moduleData.tracks.includes('Common to All'),
        trackIds: trackIds
    };
};
