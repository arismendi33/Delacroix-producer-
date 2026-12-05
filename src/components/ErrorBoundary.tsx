import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare state: ErrorBoundaryState;
  declare props: { children: React.ReactNode };

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado.'
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50 dark:bg-[#06070a] p-6">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-[#0b0f19] border border-slate-200 dark:border-white/10 shadow-xl text-center space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Algo salió mal
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-[#FF3700] via-[#FF6A00] to-[#FFAE00] text-white text-xs font-bold cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
