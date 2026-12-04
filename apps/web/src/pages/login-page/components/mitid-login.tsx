import { Box, Stack, Tab, Tabs } from '@mui/material';
import { type ReactElement, type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import MitidButton from '../../../components/ui/button/mitid-button.js';
import { setLoginService } from '../../../utils/login-result.js';

/**
 * Presents applicant tabs and the selected MitID login link.
 * @returns The MitID applicant selector and login action.
 */
export function MitidLogin(): ReactElement {
  const { t } = useTranslation();
  const [applicantType, setApplicantType] = useState<'private' | 'business'>(
    'private',
  );

  /**
   * Selects which MitID flow the login button starts.
   * @param _event - The interaction that activated the tab.
   * @param value - The selected applicant type.
   * @returns Nothing.
   */
  function selectApplicantType(
    _event: SyntheticEvent,
    value: 'private' | 'business',
  ): void {
    setApplicantType(value);
  }

  return (
    <Stack
      spacing={3}
      sx={{ alignItems: 'center', border: 1, borderColor: 'divider', p: 3 }}
    >
      <Tabs
        aria-label={t('login.applicantType')}
        onChange={selectApplicantType}
        sx={{
          maxWidth: '100%',
          '& .MuiTab-root': { textTransform: 'none', minWidth: 0, px: 3 },
          '& .Mui-selected': { bgcolor: 'action.selected' },
        }}
        value={applicantType}
      >
        <Tab
          aria-controls="mitid-applicant-panel"
          id="mitid-private-tab"
          label={t('login.privateTab')}
          value="private"
        />
        <Tab
          aria-controls="mitid-applicant-panel"
          id="mitid-business-tab"
          label={t('login.businessTab')}
          value="business"
        />
      </Tabs>
      <Box
        aria-labelledby={`mitid-${applicantType}-tab`}
        id="mitid-applicant-panel"
        role="tabpanel"
        sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}
      >
        <MitidButton
          applicantType={applicantType}
          ariaLabel={
            applicantType === 'private'
              ? t('login.private')
              : t('login.business')
          }
          href={`/api/auth/mitid/${applicantType}/start`}
          onClick={() =>
            setLoginService(
              applicantType === 'private' ? 'MitID' : 'MitID Erhverv',
            )
          }
        >
          {t('login.with')}
        </MitidButton>
      </Box>
    </Stack>
  );
}
