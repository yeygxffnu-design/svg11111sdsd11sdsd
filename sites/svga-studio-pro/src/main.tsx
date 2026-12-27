import {Component, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class StudioErrorBoundary extends Component<
  {children: ReactNode},
  {hasError: boolean; message: string}
> {
  state = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error) {
    return {hasError: true, message: error?.message || String(error)};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[SVGA Studio Pro ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="h-screen w-screen bg-[#07070a] text-[#e8e8ee] flex flex-col items-center justify-center p-6 text-center gap-4"
        >
          <div className="text-base font-bold">تعذّر تشغيل محرر SVGA Pro</div>
          <div className="max-w-md text-xs text-slate-400 break-words font-mono bg-[#11121a] border border-[#232636] rounded-lg px-4 py-3">
            {this.state.message}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-[#7c5cff] hover:bg-[#6a48f5] text-white text-xs font-bold cursor-pointer"
          >
            إعادة التحميل
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StudioErrorBoundary>
    <App />
  </StudioErrorBoundary>
);
