export const jwtSecret = (refresh = false): string => {
  const name = refresh ? 'JWT_REFRESH_SECRET' : 'JWT_SECRET';
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured privately`);
  return value;
};
