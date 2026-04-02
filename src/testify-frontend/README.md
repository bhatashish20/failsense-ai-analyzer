# Testify Frontend

A React-based frontend for the Testify test results dashboard.

## Structure

```
src/testify-frontend/
├── components/          # Reusable React components
│   ├── Header.jsx           # Top navigation header with search and user profile
│   ├── Sidebar.jsx          # Left navigation sidebar
│   ├── FailedTestsTable.jsx # Table displaying failed test results
│   ├── TestRunsTable.jsx    # Table displaying test runs and progress
│   ├── TestDetailsTable.jsx # Table for detailed test info and actions
│   └── LoginPage.jsx        # Login form component
├── layout/                 # Layout components
│   └── MainLayout.jsx      # Main application layout wrapper
├── pages/                  # Page components (for routing)
│   ├── TestResultsPage.jsx # Test results page
│   ├── TestRunsPage.jsx    # Test runs overview page
│   ├── TestDetailsPage.jsx # Test details page
│   └── LoginPage.jsx       # Login page
├── styles/                 # CSS stylesheets
│   ├── Global.css          # Global styles and utilities
│   ├── Header.css          # Header component styles
│   ├── Sidebar.css         # Sidebar component styles
│   ├── FailedTestsTable.css# Table component styles
│   ├── TestRunsTable.css   # Test runs table styles
│   ├── TestDetailsTable.css# Test details table styles
│   ├── LoginPage.css       # Login page styles
│   └── MainLayout.css      # Layout styles
├── App.jsx                 # Main application component (with routing)
├── index.jsx               # Application entry point
├── index.html              # HTML template
└── README.md               # This file
```

## Components

### Header
- Search functionality
- Language selector
- Notification bell with badge
- User profile dropdown

### Sidebar
- Testify logo/branding
- Navigation menu (Test Results, Reports, Settings)
- Sign out option
- Active state indication

### LoginPage
- Simple login form (SSO or placeholder)
- Navigates to main dashboard after login

### TestRunsTable
- Displays all test runs in a table
- Shows progress bars and pass rates
- Clickable rows to view test results for a run
- Fetches data from backend API

### FailedTestsTable
- Displays failed test results for a selected run
- Progress bars for visual data representation
- Status badges and icons
- Assignment, root cause, reviewed status
- Responsive design with horizontal scrolling
- Fetches data from backend API

### TestDetailsTable
- Shows detailed information for a single test
- Assign user, select root cause, add notes
- Add/remove JIRA links
- Mark as reviewed
- Fetches and updates data via backend API

### MainLayout
- Combines Header and Sidebar
- Provides consistent layout structure
- Responsive design considerations

## Features

- **Authentication**: Login page with navigation to dashboard
- **Routing**: Multi-page app using React Router (login, runs, results, details)
- **API Integration**: All tables fetch data from backend endpoints
- **Responsive Design**: Adapts to different screen sizes
- **Modern UI**: Clean, professional interface with hover effects
- **Data Visualization**: Progress bars and status indicators
- **Interactive Elements**: Clickable links, hover states, dropdowns, and editable fields
- **Accessibility**: Proper semantic HTML and ARIA labels

## Usage

To use this frontend in your React application:

```jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './src/testify-frontend/App';
import './src/testify-frontend/styles/Global.css';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
```

- The app starts at the login page (`/`).
- After login, users are redirected to the test runs dashboard.
- Use the sidebar to navigate between test runs, results, and details.

## Dependencies

This frontend requires the following React dependencies:
- React 18+
- ReactDOM 18+
- react-router-dom 6+

## Customization

The components are designed to be easily customizable:
- Modify CSS variables in `Global.css` for theme changes
- Update API endpoints in table components to match your backend
- Extend components with additional props for dynamic behavior

## Integration

To integrate with your existing backend:
1. Ensure your backend exposes the required API endpoints (see table components for URLs)
2. Update API URLs in the components if your backend runs on a different host/port
3. Add authentication logic to the login page as needed
4. Add error handling and loading states as required 