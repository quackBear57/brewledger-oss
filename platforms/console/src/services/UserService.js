import axios from 'axios';
import { API_BASE_URL } from '../config';
import { AuthService } from './AuthService';

/**
 * User management service for console (admin-only).
 * List org users and invite new users via backend API.
 */
export const UserService = {
  /**
   * List users for the current organization (admin only).
   * @returns {Promise<{ users: Array<{ id, name, email, role, created_at }> }>}
   */
  async getUsers() {
    const session = await AuthService.getSession();
    if (!session?.token) {
      throw new Error('Not authenticated');
    }
    try {
      const response = await axios.get(`${API_BASE_URL}/users`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      return response.data;
    } catch (error) {
      if (error.response) {
        const msg = error.response.data?.error || 'Failed to load users';
        throw new Error(msg);
      }
      if (error.request) {
        throw new Error('Network error. Please check your connection.');
      }
      throw new Error(error.message || 'An unexpected error occurred');
    }
  },

  /**
   * Give someone access to this brewery (admin only). Name and password are only for new accounts.
   * @param {Object} payload - { email, role, name?, password? }
   * @returns {Promise<{ userId, existing, message }>}
   */
  async inviteUser(payload) {
    const { name, email, password, role } = payload || {};
    if (!email?.trim()) {
      throw new Error('Email is required');
    }
    const session = await AuthService.getSession();
    if (!session?.token) {
      throw new Error('Not authenticated');
    }
    try {
      const response = await axios.post(
        `${API_BASE_URL}/auth/invite`,
        { name: name?.trim(), email: email.trim(), password, role },
        { headers: { Authorization: `Bearer ${session.token}` } }
      );
      return response.data;
    } catch (error) {
      if (error.response) {
        const msg = error.response.data?.error || 'Failed to create user';
        throw new Error(msg);
      }
      if (error.request) {
        throw new Error('Network error. Please check your connection.');
      }
      throw new Error(error.message || 'An unexpected error occurred');
    }
  },

  /**
   * Update a user's name and email (admin only).
   * @param {string} userId
   * @param {{ name: string, email: string }} payload
   */
  async updateUser(userId, payload) {
    const { name, email } = payload || {};
    if (!userId || !name?.trim() || !email?.trim()) {
      throw new Error('Name and email are required');
    }
    const session = await AuthService.getSession();
    if (!session?.token) {
      throw new Error('Not authenticated');
    }
    try {
      const response = await axios.patch(
        `${API_BASE_URL}/users/${encodeURIComponent(userId)}`,
        { name: name.trim(), email: email.trim() },
        { headers: { Authorization: `Bearer ${session.token}` } }
      );
      return response.data;
    } catch (error) {
      if (error.response) {
        throw new Error(error.response.data?.error || 'Failed to update user');
      }
      if (error.request) {
        throw new Error('Network error. Please check your connection.');
      }
      throw new Error(error.message || 'An unexpected error occurred');
    }
  },

  /** Make a member an admin or a user (admin only). */
  async setRole(userId, role) {
    try {
      await axios.patch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}`, { role }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
    } catch (error) {
      throw new Error(error.response?.data?.error || 'Network error. Please check your connection.');
    }
  },

  /**
   * Remove a user from the current organization (admin only).
   * @param {string} userId
   */
  async removeUser(userId) {
    if (!userId) throw new Error('User ID is required');
    const session = await AuthService.getSession();
    if (!session?.token) {
      throw new Error('Not authenticated');
    }
    try {
      const response = await axios.delete(
        `${API_BASE_URL}/users/${encodeURIComponent(userId)}`,
        { headers: { Authorization: `Bearer ${session.token}` } }
      );
      return response.data;
    } catch (error) {
      if (error.response) {
        throw new Error(error.response.data?.error || 'Failed to remove user');
      }
      if (error.request) {
        throw new Error('Network error. Please check your connection.');
      }
      throw new Error(error.message || 'An unexpected error occurred');
    }
  },
};
