# API Filtering & Sorting Guide

## Overview

All endpoints now support backend filtering and sorting via query parameters. This provides better performance and scalability compared to frontend-only filtering.

**Endpoints with filtering/sorting:**
- **Admin**: Tracks API, Modules API
- **Student**: Student Preferences API

## Tracks API

### Endpoint
```
GET /api/tracks
```

### Query Parameters

#### Filtering

| Parameter | Values | Description |
|-----------|--------|-------------|
| `status` | `active`, `published`, `draft`, `inactive` | Filter by publication status |
| `search` | string | Search in track name or code (case-insensitive) |

#### Sorting

| Parameter | Values | Description |
|-----------|--------|-------------|
| `sort_by` | `track_name`, `track_code`, `created_at`, `is_active` | Field to sort by (default: `track_name`) |
| `sort_order` | `asc`, `desc` | Sort direction (default: `asc`) |

### Examples

```bash
# Get all active tracks, sorted by name
GET /api/tracks?status=active&sort_by=track_name&sort_order=asc

# Search for tracks containing "AI"
GET /api/tracks?search=AI

# Get draft tracks, sorted by creation date (newest first)
GET /api/tracks?status=draft&sort_by=created_at&sort_order=desc

# Combine filters
GET /api/tracks?status=active&search=Machine&sort_by=track_code&sort_order=asc
```

## Modules API

### Endpoint
```
GET /api/modules
```

### Query Parameters

#### Filtering

| Parameter | Values | Description |
|-----------|--------|-------------|
| `status` | `active`, `published`, `draft`, `inactive`, `all` | Filter by publication status (default: `active`) |
| `search` | string | Search in module name, code, or description |
| `semester` | `SEMESTER_1`, `SEMESTER_2`, `FULL_YEAR`, `FLEXIBLE` | Filter by semester |
| `min_credits` | integer | Minimum credits (inclusive) |
| `max_credits` | integer | Maximum credits (inclusive) |
| `excludeCommon` | `true`, `false` | Exclude COMMON_ALL modules (default: `false`) |

#### Sorting

| Parameter | Values | Description |
|-----------|--------|-------------|
| `sort_by` | `module_name`, `module_code`, `credits`, `semester`, `created_at`, `is_active` | Field to sort by (default: `module_name`) |
| `sort_order` | `asc`, `desc` | Sort direction (default: `asc`) |

### Examples

```bash
# Get all active modules, sorted by name
GET /api/modules?status=active&sort_by=module_name&sort_order=asc

# Search for modules containing "Machine Learning"
GET /api/modules?search=Machine%20Learning

# Get modules for Semester 1, sorted by credits (highest first)
GET /api/modules?semester=SEMESTER_1&sort_by=credits&sort_order=desc

# Get modules with 10-20 credits
GET /api/modules?min_credits=10&max_credits=20

# Get all modules (including drafts) for track assignment
GET /api/modules?status=all&excludeCommon=true&sort_by=module_name

# Combine multiple filters
GET /api/modules?status=active&semester=FULL_YEAR&min_credits=15&sort_by=credits&sort_order=desc
```

## Student Preferences API

### Endpoint
```
GET /api/student/preferences
```

**Authentication Required**: Yes (Student role)

### Query Parameters

#### Track-Level Filtering & Sorting

| Parameter | Values | Description |
|-----------|--------|-------------|
| `search` | string | Search in track name or code (case-insensitive) |
| `sort_by` | `track_name`, `track_code`, `created_at` | Field to sort tracks by (default: `track_name`) |
| `sort_order` | `asc`, `desc` | Sort direction for tracks (default: `asc`) |

#### Module-Level Filtering & Sorting (within each track)

| Parameter | Values | Description |
|-----------|--------|-------------|
| `module_search` | string | Search in optional module name or code (applies to all tracks) |
| `module_sort_by` | `module_name`, `module_code`, `credits`, `semester` | Field to sort optional modules by (default: `module_name`) |
| `module_sort_order` | `asc`, `desc` | Sort direction for optional modules (default: `asc`) |

### Response Format

Returns all published tracks with:
- Core modules (pre-selected, cannot be changed)
- Optional modules (student must select)
- Student's current preferences (draft or submitted)
- Selection requirements (mandatory count, extra count)

```json
{
  "data": [
    {
      "track_id": 1,
      "track_name": "Artificial Intelligence",
      "track_code": "AI",
      "description": "...",
      "color_hex": "#FF5733",
      "core_modules": [...],
      "optional_modules": [...],
      "optional_requirement": {
        "mandatory_count": 3,
        "extra_count": 3,
        "total_available": 15,
        "effective_extra": 3,
        "total_required": 6
      },
      "student_preference": {
        "track_rank": 1,
        "modules": [...],
        "status": "draft",
        "submitted_at": null
      }
    }
  ]
}
```

### Examples

```bash
# Get all tracks, sorted by name
GET /api/student/preferences?sort_by=track_name&sort_order=asc

# Search for tracks containing "Machine"
GET /api/student/preferences?search=Machine

# Search for modules within tracks
GET /api/student/preferences?module_search=Learning

# Sort tracks by code, and modules by credits (highest first)
GET /api/student/preferences?sort_by=track_code&module_sort_by=credits&module_sort_order=desc

# Combine all filters
GET /api/student/preferences?search=AI&sort_by=track_name&module_search=Neural&module_sort_by=credits&module_sort_order=desc
```

### Use Cases

1. **Track Discovery**: Students can search and sort tracks to find their interests
2. **Module Comparison**: Sort modules by credits to see workload
3. **Quick Selection**: Search for specific modules across all tracks
4. **Preference Review**: View all tracks with their saved preferences

## Frontend Implementation Examples

### React/TypeScript Example

```typescript
// Track filtering hook
const useTracks = (filters: {
  status?: 'active' | 'draft' | 'all';
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) => {
  const queryParams = new URLSearchParams();
  
  if (filters.status) queryParams.append('status', filters.status);
  if (filters.search) queryParams.append('search', filters.search);
  if (filters.sortBy) queryParams.append('sort_by', filters.sortBy);
  if (filters.sortOrder) queryParams.append('sort_order', filters.sortOrder);
  
  const { data, isLoading } = useQuery({
    queryKey: ['tracks', filters],
    queryFn: () => 
      axios.get(`/api/tracks?${queryParams.toString()}`)
        .then(res => res.data.data)
  });
  
  return { tracks: data, isLoading };
};

// Usage
const { tracks, isLoading } = useTracks({
  status: 'active',
  search: 'AI',
  sortBy: 'track_name',
  sortOrder: 'asc'
});
```

### JavaScript/Axios Example

```javascript
// Function to fetch filtered tracks
async function fetchTracks(filters = {}) {
  const params = new URLSearchParams();
  
  if (filters.status) params.append('status', filters.status);
  if (filters.search) params.append('search', filters.search);
  if (filters.sortBy) params.append('sort_by', filters.sortBy);
  if (filters.sortOrder) params.append('sort_order', filters.sortOrder);
  
  const response = await axios.get(`/api/tracks?${params.toString()}`);
  return response.data.data;
}

// Usage
const tracks = await fetchTracks({
  status: 'active',
  search: 'Machine Learning',
  sortBy: 'created_at',
  sortOrder: 'desc'
});
```

## Response Format

Both endpoints return data in the same format:

```json
{
  "data": [
    {
      "track_id": 1,
      "track_name": "Artificial Intelligence",
      "track_code": "AI",
      // ... other fields
    }
  ]
}
```

## Performance Considerations

### Why Backend Filtering?

1. **Efficiency**: Only sends data that matches filters
2. **Scalability**: Works with large datasets (1000+ items)
3. **Network**: Reduces payload size
4. **Database**: Uses indexed queries for fast filtering
5. **Consistency**: Same behavior across all clients

### When to Use Frontend Filtering

Frontend filtering is acceptable for:
- Small datasets (< 100 items)
- Real-time UI interactions (e.g., typing in search box)
- Offline capabilities

### Hybrid Approach (Recommended)

For best UX, combine both:

1. **Backend**: Initial load, pagination, major filters
2. **Frontend**: Real-time search as user types (debounced), then send to backend

Example:
```typescript
// Debounced search - sends to backend after user stops typing
const [searchTerm, setSearchTerm] = useState('');
const debouncedSearch = useDebounce(searchTerm, 500);

useEffect(() => {
  // Trigger backend search when debounced term changes
  refetch();
}, [debouncedSearch]);
```

## Pagination (Future Enhancement)

For very large datasets, consider adding pagination:

```
GET /api/tracks?page=1&per_page=20&status=active
```

This would require updating the controllers to use Laravel's pagination.

## Error Handling

All endpoints return standard error responses:

```json
{
  "message": "Error message",
  "error": "Error type"
}
```

Status codes:
- `200`: Success
- `401`: Unauthenticated (missing/invalid token)
- `403`: Forbidden (not admin/student, or wrong role)
- `422`: Validation error
- `500`: Server error

**Note**: Student endpoints require `auth:sanctum` middleware and `STUDENT` role. Admin endpoints require both `auth:sanctum` and `admin` middleware with `ADMIN` role.

