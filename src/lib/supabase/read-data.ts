import "server-only";

export function readData<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error("The database read failed.", { cause: error });
  return data;
}
