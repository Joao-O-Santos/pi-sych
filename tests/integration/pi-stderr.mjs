// Pi warns when an intentionally isolated agent directory has no models.
export function withoutNoModelsWarning(stderr) {
	return stderr.replace(
		/^Warning: No models available\. Use \/login to log into a provider via OAuth or API key\. See:\n  [^\n]*\/docs\/providers\.md\n  [^\n]*\/docs\/models\.md\n/m,
		"",
	);
}
