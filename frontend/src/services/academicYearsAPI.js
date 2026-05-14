import { API_URLS } from '../utils/constants';
import { getHeaders, handleResponse } from './api';

export const academicYearsAPI = {
    /**
     * Get all academic years
     * @returns {Promise<Array>} List of academic years
     */
    getAll: async () => {
        const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.LIST}`;

        const response = await fetch(url, {
            method: 'GET',
            headers: getHeaders(),
        });

        return handleResponse(response);
    },

    /**
     * Create a new academic year
     * @param {Object} data - Year data
     * @returns {Promise<Object>} Created year
     */
    create: async (data) => {
        const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.CREATE}`;

        const response = await fetch(url, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });

        return handleResponse(response);
    },

    /**
     * Update an academic year
     * @param {number|string} id - Year ID
     * @param {Object} data - Update data
     * @returns {Promise<Object>} Updated year
     */
    update: async (id, data) => {
        const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.UPDATE(id)}`;

        const response = await fetch(url, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });

        return handleResponse(response);
    },

    /**
     * Delete an academic year
     * @param {number|string} id - Year ID
     * @returns {Promise<Object>}
     */
    delete: async (id) => {
        const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.DELETE(id)}`;

        const response = await fetch(url, {
            method: 'DELETE',
            headers: getHeaders(),
        });

        return handleResponse(response);
    },

    /**
     * Set an academic year as current (Rollover)
     * @param {number|string} id - Year ID
     * @param {Object} options - Rollover options
     * @param {boolean} options.archive_students - Archive students from old year
     * @param {boolean} options.reset_form_config - Reset enrollment form
     * @returns {Promise<Object>} Response with archived_students count
     */
    makeCurrent: async (id, options = {}) => {
        const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.MAKE_CURRENT(id)}`;

        const response = await fetch(url, {
            method: 'PATCH',
            headers: getHeaders(),
            body: JSON.stringify(options),
        });

        return handleResponse(response);
    }
};
