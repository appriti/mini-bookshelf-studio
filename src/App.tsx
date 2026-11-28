import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BookRouteScreen } from './components/book-card/BookRouteScreen';
import { MobileFrame } from './components/layout/MobileFrame';
import { PrintStudioScreen } from './components/print-studio/PrintStudioScreen';
import { ShelfScreen } from './components/shelf/ShelfScreen';
import { WorkshopScreen } from './components/workshop/WorkshopScreen';
import { StudioProvider } from './state/StudioContext';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <StudioProvider>
        <MobileFrame>
          <Routes>
            <Route path="/" element={<Navigate to="/shelf" replace />} />
            <Route path="/shelf" element={<ShelfScreen />} />
            <Route path="/print" element={<PrintStudioScreen />} />
            <Route path="/book/:id" element={<BookRouteScreen />} />
            <Route path="/t/:tagId" element={<BookRouteScreen />} />
            <Route path="/workshop" element={<WorkshopScreen />} />
            <Route path="*" element={<Navigate to="/shelf" replace />} />
          </Routes>
        </MobileFrame>
      </StudioProvider>
    </BrowserRouter>
  );
};

export default App;
