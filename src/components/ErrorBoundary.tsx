import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8F8F6] px-6 py-12">
          <div className="w-full max-w-md rounded-lg border border-[#E4E2DC] bg-white p-8 text-center">
            <img
              src="/assets/aistudio/ENLIGHT_logo_500_X_500_c36d7e1c.png"
              alt="Enlight logo"
              className="mx-auto h-12 w-12 rounded-full object-contain"
            />
            <h1 className="mt-4 font-display text-2xl font-semibold text-[#18181B]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#52525B]">
              Please reload the page to continue working on your assessments.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 cursor-pointer rounded-md bg-[#1E3A8A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#172E6E]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
