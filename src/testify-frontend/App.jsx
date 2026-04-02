// ===================== Imports =====================
import {
  Navigate,
  Route,
  BrowserRouter as Router,
  Routes,
} from 'react-router-dom';
import { Permission } from '../shared/rbac.js';
import {
  AuthProvider,
  ProtectedRoute,
  RequirePermission,
} from './context/AuthContext';
import { FiltersProvider } from './context/FiltersContext';
import { ThemeProvider } from './context/ThemeContext';
import { UserPreferencesProvider } from './context/UserPreferencesContext';
import PreferencesPage from './features/preferences/PreferencesPage';
import ScheduledRunsPage from './features/scheduled-runs/ScheduledRunsPage';
import { TestBatchPage } from './features/ui-v2/batch/TestBatchPage';
import { TestDetailsPage } from './features/ui-v2/test-details/TestDetailsPage';
import FailedTestsPage from './pages/api/FailedTestsPage';
import APITestDetailsPage from './pages/api/TestDetailsPage';
import LoginPage from './pages/login/LoginPage';
import ManageProductAssignmentPage from './pages/settings/ManageProductAssignmentPage';
import SettingsLayout, {
  SettingsIndexRedirect,
} from './pages/settings/SettingsLayout';
import UsersPage from './pages/settings/UsersPage';
import TestRunsPage from './pages/shared/TestRunsPage';
import FailedTestPage from './pages/ui/FailedTestPage';
import UITestDetailsPage from './pages/ui/TestDetailsPage';
import './styles/shared/global.css';

// ===================== Component =====================
function App() {
  // ========== Render ==========
  return (
    <div className='App'>
      <Router>
        <AuthProvider>
          <UserPreferencesProvider>
            <ThemeProvider>
              <FiltersProvider>
                <Routes>
                  <Route path='/' element={<LoginPage />} />
                  <Route
                    path='/test-runs'
                    element={
                      <ProtectedRoute>
                        <TestRunsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/ui-failing-tests'
                    element={
                      <ProtectedRoute>
                        <FailedTestPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/ui-test-details'
                    element={
                      <ProtectedRoute>
                        <UITestDetailsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/api-failing-tests'
                    element={
                      <ProtectedRoute>
                        <FailedTestsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/api-test-details'
                    element={
                      <ProtectedRoute>
                        <APITestDetailsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/ui/batch'
                    element={
                      <ProtectedRoute>
                        <TestBatchPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/ui/test'
                    element={
                      <ProtectedRoute>
                        <TestDetailsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/scheduled-runs'
                    element={
                      <ProtectedRoute>
                        <ScheduledRunsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/preferences'
                    element={
                      <ProtectedRoute>
                        <PreferencesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path='/settings'
                    element={
                      <ProtectedRoute>
                        <RequirePermission permission={Permission.USERS_VIEW}>
                          <SettingsLayout />
                        </RequirePermission>
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<SettingsIndexRedirect />} />
                    <Route path='users' element={<UsersPage />} />
                    <Route
                      path='manage-product-assignment'
                      element={
                        <RequirePermission
                          permission={Permission.PRODUCT_ASSIGNMENT_VIEW}
                        >
                          <ManageProductAssignmentPage />
                        </RequirePermission>
                      }
                    />
                  </Route>
                  <Route
                    path='/users'
                    element={<Navigate to='/settings/users' replace />}
                  />
                </Routes>
              </FiltersProvider>
            </ThemeProvider>
          </UserPreferencesProvider>
        </AuthProvider>
      </Router>
    </div>
  );
}

// ===================== Export =====================
export default App;
