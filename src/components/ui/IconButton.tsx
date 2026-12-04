import { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

type IconButtonProps = Omit<ComponentProps<typeof Button>, 'children' | 'title' | 'aria-label'> & {
  label: string;
  icon: ReactNode;
};

// Bouton réduit à une icône : le libellé reste disponible en infobulle et pour les lecteurs d'écran
export function IconButton({ label, icon, className, isLoading, type = 'button', variant = 'ghost', ...props }: IconButtonProps) {
  return (
    <Button
      type={type}
      variant={variant}
      isLoading={isLoading}
      title={label}
      aria-label={label}
      className={cn('h-10 w-10 shrink-0 !p-0 [&>svg.animate-spin]:m-0', className)}
      {...props}
    >
      {isLoading ? null : icon}
    </Button>
  );
}
