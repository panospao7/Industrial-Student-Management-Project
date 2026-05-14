import {
  transformSemester,
  transformSemesterFromBackend,
  getColorHex,
  getColorName,
  transformTrack,
  transformModule,
  transformModuleDataForBackend,
  getTrackIdsFromNames,
} from './transformers';

describe('transformers', () => {
  describe('semester transforms', () => {
    test('transformSemester passes through valid enum values', () => {
      expect(transformSemester('SEMESTER_1')).toBe('SEMESTER_1');
      expect(transformSemester('SEMESTER_2')).toBe('SEMESTER_2');
      expect(transformSemester('FLEXIBLE')).toBe('FLEXIBLE');
    });

    test('transformSemester falls back to FLEXIBLE for invalid values', () => {
      expect(transformSemester('INVALID')).toBe('FLEXIBLE');
      expect(transformSemester(null)).toBe('FLEXIBLE');
    });

    test('transformSemesterFromBackend falls back to SEMESTER_1 for invalid values', () => {
      expect(transformSemesterFromBackend('INVALID')).toBe('SEMESTER_1');
    });
  });

  describe('color helpers', () => {
    test('getColorHex maps known color names', () => {
      expect(getColorHex('red')).toBe('#ef4444');
      expect(getColorHex('pascal-blue')).toBe('#2563eb');
    });

    test('getColorHex falls back to blue for unknown names', () => {
      expect(getColorHex('unknown')).toBe('#3b82f6');
    });

    test('getColorName maps known hex values', () => {
      expect(getColorName('#ef4444')).toBe('red');
      expect(getColorName('#2563eb')).toBe('pascal-blue');
    });

    test('getColorName falls back to blue for unknown hex', () => {
      expect(getColorName('#ffffff')).toBe('blue');
    });
  });

  describe('track transforms', () => {
    const backendTrack = {
      track_id: 1,
      track_code: 'WT',
      track_name: 'Web Technologies',
      description: 'description',
      is_active: true,
      color_hex: '#ef4444',
      core_modules: [{ module_id: 10 }, { module_id: 11 }],
      optional_modules: [{ module_id: 20 }],
      selection_rules: [{ selection_group: 1, min_required: 2 }],
    };

    test('transformTrack maps basic fields and counts modules', () => {
      const result = transformTrack(backendTrack);

      expect(result.id).toBe(1);
      expect(result.code).toBe('WT');
      expect(result.name).toBe('Web Technologies');
      expect(result.modules).toBe(3);
      expect(result.status).toBe('published');
      expect(result.coreModuleIds).toEqual([10, 11]);
      expect(result.optionalModuleIds).toEqual([20]);
      expect(result.optionalModulesMinRequired).toBe(2);
    });
  });

  describe('module transforms', () => {
    const tracks = [
      { id: 1, name: 'Track A' },
      { id: 2, name: 'Track B' },
    ];

    test('transformModule maps backend module to UI model with track names', () => {
      const backendModule = {
        module_id: 5,
        module_code: 'M1',
        module_name: 'Module 1',
        description: 'desc',
        credits: 15,
        semester: 'SEMESTER_1',
        min_capacity: 3,
        is_active: true,
        assigned_track_ids: [1],
      };

      const result = transformModule(backendModule, tracks);

      expect(result.id).toBe(5);
      expect(result.code).toBe('M1');
      expect(result.name).toBe('Module 1');
      expect(result.tracks).toEqual(['Track A']);
      expect(result.semester).toBe('SEMESTER_1');
      expect(result.status).toBe('published');
    });

    test('getTrackIdsFromNames ignores General and unknown names', () => {
      const trackNames = ['Track A', 'Common to All', 'Unknown'];
      const ids = getTrackIdsFromNames(trackNames, tracks);

      expect(ids).toEqual([1]);
    });

    test('transformModuleDataForBackend maps module data to backend payload', () => {
      const moduleData = {
        code: 'M1',
        name: 'Module 1',
        description: 'desc',
        credits: 15,
        minParticipants: 3,
        semester: 'SEMESTER_2',
        status: 'published',
        tracks: ['Track A'],
      };

      const payload = transformModuleDataForBackend(moduleData, tracks);

      expect(payload).toMatchObject({
        module_code: 'M1',
        module_name: 'Module 1',
        min_capacity: 3,
        semester: 'SEMESTER_2',
        is_active: true,
        isCommonAll: false,
      });
      expect(payload.trackIds).toEqual([1]);
    });

    test('transformModuleDataForBackend flags isCommonAll when General is selected', () => {
      const moduleData = {
        code: 'M1',
        name: 'Module 1',
        tracks: ['Common to All'],
      };

      const payload = transformModuleDataForBackend(moduleData, tracks);

      expect(payload.isCommonAll).toBe(true);
      expect(payload.trackIds).toEqual([]);
    });
  });
});

