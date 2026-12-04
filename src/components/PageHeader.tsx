import { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  width?: string;
  children?: ReactNode;
}

export const SURFACE = 'rounded-2xl border border-gray-200 shadow-sm';

export function PageHeader({ title, subtitle, width = 'max-w-4xl', children }: PageHeaderProps) {
  return (
    <header className="relative overflow-hidden bg-gradient-to-br from-gray-900 via-primary-900 to-ia-purpleDark px-4 pb-16 pt-8 text-white sm:px-6 lg:px-8">
      <div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-ia-cyan/20 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-ia-purple/30 blur-3xl" />
      <div className={`relative mx-auto ${width}`}>
        <p className="text-sm font-semibold uppercase tracking-widest text-ia-cyanLight">BOSS · Évaluation 360°</p>
        <h1 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <div className="mt-2 text-primary-100">{subtitle}</div>}
        {children}
      </div>
    </header>
  );
}
