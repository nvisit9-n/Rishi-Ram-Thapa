import { getAdminAuth } from '../api/_lib/firebaseAdmin.js';
import { getServerFirebaseConfigStatus } from '../api/_lib/firebaseAdmin.js';

const REQUIRED_PROJECT_ID = 'rishi-portfolio-staging';

async function main(): Promise<void> {
  const configuredProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (configuredProjectId !== REQUIRED_PROJECT_ID) {
    throw new Error(
      `Refusing to run: set FIREBASE_PROJECT_ID=${REQUIRED_PROJECT_ID}. No project was changed.`
    );
  }

  const status = getServerFirebaseConfigStatus();
  if (!status.configured) {
    throw new Error(
      'Firebase Admin credentials are unavailable or invalid. Configure ADC or the existing FIREBASE_SERVICE_ACCOUNT_JSON / FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY variables.'
    );
  }

  const auth = getAdminAuth();
  if (!auth) {
    throw new Error('Firebase Admin Auth could not initialize. No project was changed.');
  }

  const manager = auth.projectConfigManager();
  const before = await manager.getProjectConfig();
  const existing = before.multiFactorConfig;
  const providers = [...(existing?.providerConfigs ?? [])];
  const existingTotpIndex = providers.findIndex((provider) => Boolean(provider.totpProviderConfig));

  if (
    existingTotpIndex >= 0 &&
    providers[existingTotpIndex]?.state === 'ENABLED' &&
    existing?.state === 'ENABLED' &&
  ) {
    console.log(
      JSON.stringify({
        result: 'already_enabled',
        projectId: REQUIRED_PROJECT_ID,
        totp: 'ENABLED',
        smsSecondFactor: (existing?.factorIds ?? []).includes('phone') ? 'PRESERVED' : 'NOT_ENABLED',
      })
    );
    return;
  }

  const totpProvider = {
    state: 'ENABLED' as const,
    totpProviderConfig: { adjacentIntervals: 1 },
  };

  if (existingTotpIndex >= 0) {
    providers[existingTotpIndex] = totpProvider;
  } else {
    providers.push(totpProvider);
  }

  await manager.updateProjectConfig({
    multiFactorConfig: {
      state: 'ENABLED',
      // Preserve existing phone MFA for non-admin users; owner sign-in is enforced as TOTP-only in app/API code.
      factorIds: existing?.factorIds ?? [],
      providerConfigs: providers,
    },
  });

  const after = await manager.getProjectConfig();
  const totpEnabled =
    after.multiFactorConfig?.state === 'ENABLED' &&
    after.multiFactorConfig.providerConfigs?.some(
      (provider) =>
        provider.state === 'ENABLED' && Boolean(provider.totpProviderConfig)
    );
  const phoneFactorsPreserved =
    JSON.stringify([...(after.multiFactorConfig?.factorIds ?? [])].sort()) ===
    JSON.stringify([...(existing?.factorIds ?? [])].sort());

  if (!totpEnabled || !phoneFactorsPreserved) {
    throw new Error(
      'Firebase accepted the update but TOTP could not be confirmed as enabled. Inspect project configuration before proceeding.'
    );
  }

  console.log(
    JSON.stringify({
      result: 'enabled_and_verified',
      projectId: REQUIRED_PROJECT_ID,
      totp: 'ENABLED',
      adjacentIntervals: 1,
      smsSecondFactor: phoneFactorsPreserved && (after.multiFactorConfig?.factorIds ?? []).includes('phone') ? 'PRESERVED' : 'NOT_ENABLED',
    })
  );
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'Unknown error while configuring TOTP.';
  console.error(`TOTP configuration failed: ${message}`);
  process.exitCode = 1;
});
