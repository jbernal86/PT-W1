/** True in the build that runs as a private page inside the Claude app (`npm run build:artifact`). */
export const IS_ARTIFACT = import.meta.env.MODE === 'artifact';
