import { Box, Button } from '@mui/material';
import type { ReactElement, ReactNode } from 'react';

interface MitidButtonProps {
  href: string;
  applicantType: 'private' | 'business';
  ariaLabel: string;
  children: ReactNode;
  onClick?: () => void;
}

/**
 * Renders a login label followed by the selected MitID logo.
 * @param props - The login destination, applicant type, and button labels.
 * @returns The branded MitID login button.
 */
export default function MitidButton({
  href,
  applicantType,
  ariaLabel,
  children,
  onClick,
}: MitidButtonProps): ReactElement {
  return (
    <Button
      aria-label={ariaLabel}
      endIcon={
        <Box
          component="span"
          sx={{
            display: 'inline-flex',
            position: 'relative',
            alignItems: 'center',
            height: '2em',
          }}
        >
          <Box
            alt=""
            component="img"
            src="/mitid/logos/mitid-logo-white.svg"
            sx={{
              display: 'block',
              position: applicantType === 'private' ? 'static' : 'absolute',
              height: '1em',
              width: 'auto',
              visibility: applicantType === 'private' ? 'visible' : 'hidden',
            }}
          />
          <Box
            alt=""
            component="img"
            src="/mitid/logos/mitid-erhverv-logo-white.svg"
            sx={{
              display: 'block',
              position: applicantType === 'business' ? 'static' : 'absolute',
              // The Erhverv lettering fills roughly half its circular mark.
              height: '2em',
              width: 'auto',
              visibility: applicantType === 'business' ? 'visible' : 'hidden',
            }}
          />
        </Box>
      }
      href={href}
      onClick={onClick}
      sx={{
        width: 360,
        height: 50,
        maxWidth: '100%',
        '& .MuiButton-endIcon': {
          minHeight: '2em',
          alignItems: 'center',
        },
        '& .MuiButton-endIcon > span': { fontSize: 'inherit' },
        backgroundColor: 'mitIdPrimary.main',
        color: 'mitIdPrimary.contrastText',
        fontFamily: '"MitID Plex", sans-serif',
        fontWeight: 600,
        textTransform: 'none',
      }}
    >
      {children}
    </Button>
  );
}
