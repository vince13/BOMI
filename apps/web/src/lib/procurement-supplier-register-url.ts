export function procurementSupplierRegisterHref(archived: boolean): string {
  return archived ? "/procurement?suppliers=archive" : "/procurement";
}