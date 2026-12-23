import { openDatabaseFor } from '../db';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import { API_BASE_URL } from '../config';

export const AuthService = {
  async getSession() {
    const token = localStorage.getItem('token');
    if (!token) return null;
    
    // Check if token is still valid on server
    try {
      return {
        token,
        orgId: localStorage.getItem('orgId'),
        userId: localStorage.getItem('userId'),
        orgName: localStorage.getItem('orgName'),
        maxLocations: localStorage.getItem('maxLocations'),
        userName: localStorage.getItem('userName'),
        role: localStorage.getItem('userRole'),
        breweries: JSON.parse(localStorage.getItem('breweries') || '[]'),
        lastSyncTimestamp: localStorage.getItem('lastSyncTimestamp'),
        trialEndsAt: localStorage.getItem('trialEndsAt'),
        subscriptionPlan: localStorage.getItem('subscriptionPlan'),
        subscriptionStatus: localStorage.getItem('subscriptionStatus')
      };
    } catch (e) {
      await this.logout();
      return null;
    }
  },

  /**
   * Ask the server about this sign-in and refresh the saved details.
   * Being offline is not a reason to sign out; only the server saying so (401) is.
   */
  async checkAuth() {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const { data } = await axios.get(`${API_BASE_URL}/session`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000
      });
      if (localStorage.getItem('token') === token) await this.setSession({ ...data, token });
    } catch (e) {
      if (e.response?.status === 401) await this.endSession(token);
    }
  },

  /** The server no longer accepts this token. Data on the device stays for the next sign-in. */
  async endSession(token) {
    if (localStorage.getItem('token') !== token) return;
    await this.clearSession();
    window.location.href = '/login?expired=1';
  },

  async setSession(session) {
    localStorage.setItem('token', session.token);
    localStorage.setItem('orgId', session.orgId);
    localStorage.setItem('userId', session.userId);
    localStorage.setItem('orgName', session.orgName);
    // Finish creating it before moving on; see onDevice in db.js
    await openDatabaseFor(session.orgId, session.userId).open();
    if (session.maxLocations) localStorage.setItem('maxLocations', session.maxLocations);
    if (session.userName) localStorage.setItem('userName', session.userName);
    if (session.breweries) localStorage.setItem('breweries', JSON.stringify(session.breweries));
    if (session.role) localStorage.setItem('userRole', session.role);
    if (session.deviceId) localStorage.setItem('device_id', session.deviceId);
    if (session.lastSyncTimestamp) localStorage.setItem('lastSyncTimestamp', session.lastSyncTimestamp);
    
    // Explicitly handle null/undefined for subscription fields to ensure they are updated or cleared
    if (session.trialEndsAt !== undefined) localStorage.setItem('trialEndsAt', session.trialEndsAt || '');
    if (session.subscriptionPlan !== undefined) localStorage.setItem('subscriptionPlan', session.subscriptionPlan || '');
    if (session.subscriptionStatus !== undefined) localStorage.setItem('subscriptionStatus', session.subscriptionStatus || '');
    // lastSeq is legacy/local naming, we use lastSyncTimestamp mostly now
  },

  async clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('orgId');
    localStorage.removeItem('userId');
    localStorage.removeItem('orgName');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
    localStorage.removeItem('breweries');
    localStorage.removeItem('lastSyncTimestamp');
    localStorage.removeItem('trialEndsAt');
    localStorage.removeItem('subscriptionPlan');
    localStorage.removeItem('subscriptionStatus');
    // Don't clear device_id usually
  },

  async logout() {
    await this.clearSession();
    window.location.href = '/login';
  },

  async getDeviceId() {
    let deviceId = localStorage.getItem('device_id');
    if (!deviceId) {
      deviceId = uuidv4();
      localStorage.setItem('device_id', deviceId);
    }
    return deviceId;
  },
  
  async updateLastSync(timestamp) {
    if (timestamp) {
      localStorage.setItem('lastSyncTimestamp', timestamp);
    }
  },

  async requestPasswordReset(email) {
    const res = await axios.post(`${API_BASE_URL}/auth/request-password-reset`, { email });
    return res.data;
  },

  async resetPassword(token, newPassword) {
    const res = await axios.post(`${API_BASE_URL}/auth/reset-password`, { token, newPassword });
    return res.data;
  }
};
