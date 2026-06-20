import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: 'STUDENT' | 'FACULTY' | 'HOD' | 'PLACEMENT_OFFICER' | 'ADMIN';
  isProfileSetup: boolean;
}

interface StudentInfo {
  id: string;
  rollNumber: string;
  branch: string;
  department: string;
  year: number;
  section: string;
}

interface AuthState {
  user: UserInfo | null;
  studentInfo: StudentInfo | null;
  accessToken: string | null;
  refreshToken: string | null;
  loading: boolean;
  error: string | null;
}

// Load initial state from local storage
const storedUser = localStorage.getItem('user');
const storedStudentInfo = localStorage.getItem('studentInfo');
const storedAccess = localStorage.getItem('accessToken');
const storedRefresh = localStorage.getItem('refreshToken');

const initialState: AuthState = {
  user: storedUser ? JSON.parse(storedUser) : null,
  studentInfo: storedStudentInfo ? JSON.parse(storedStudentInfo) : null,
  accessToken: storedAccess || null,
  refreshToken: storedRefresh || null,
  loading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    authStart: (state) => {
      state.loading = true;
      state.error = null;
    },
    authSuccess: (
      state,
      action: PayloadAction<{
        user: UserInfo;
        studentInfo: StudentInfo | null;
        accessToken: string;
        refreshToken: string;
      }>
    ) => {
      state.loading = false;
      state.user = action.payload.user;
      state.studentInfo = action.payload.studentInfo;
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;

      localStorage.setItem('user', JSON.stringify(action.payload.user));
      if (action.payload.studentInfo) {
        localStorage.setItem('studentInfo', JSON.stringify(action.payload.studentInfo));
      }
      localStorage.setItem('accessToken', action.payload.accessToken);
      localStorage.setItem('refreshToken', action.payload.refreshToken);
    },
    authFailure: (state, action: PayloadAction<string>) => {
      state.loading = false;
      state.error = action.payload;
    },
    updateStudentDetails: (state, action: PayloadAction<StudentInfo>) => {
      state.studentInfo = action.payload;
      localStorage.setItem('studentInfo', JSON.stringify(action.payload));
    },
    logout: (state) => {
      state.user = null;
      state.studentInfo = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.loading = false;
      state.error = null;

      localStorage.removeItem('user');
      localStorage.removeItem('studentInfo');
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
    },
    clearError: (state) => {
      state.error = null;
    },
  },
});

export const {
  authStart,
  authSuccess,
  authFailure,
  updateStudentDetails,
  logout,
  clearError,
} = authSlice.actions;

export default authSlice.reducer;
