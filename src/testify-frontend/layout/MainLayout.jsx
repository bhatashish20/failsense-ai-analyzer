// ===================== Imports =====================
import React from 'react';
import ScrollToTop from '../components/shared/ScrollToTop';
import Sidebar from '../components/shared/Sidebar';
import Header from '../features/header/Header';
import '../styles/shared/main-layout.css';

// ===================== Component =====================
const MainLayout = ({ children }) => {
  // ========== Render ==========
  return (
    <div className='app-layout'>
      <Sidebar />
      <div className='main-layout'>
        <Header />
        <main className='main-content'>{children}</main>
        <ScrollToTop />
      </div>
    </div>
  );
};

// ===================== Export =====================
export default MainLayout;
