// 細細個測試工具：test(name, fn) + testAsync + summary()
let pass = 0;
let fail = 0;
const pending: Promise<void>[] = [];

export function test(name: string, fn: () => void): void {
  try {
    fn();
    pass++;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail++;
    console.log(`FAIL  ${name}\n      ${(e as Error).message}`);
  }
}

/** 非同步測試：summary() 會等全部完成 */
export function testAsync(name: string, fn: () => Promise<void>): void {
  pending.push(
    (async () => {
      try {
        await fn();
        pass++;
        console.log(`PASS  ${name}`);
      } catch (e) {
        fail++;
        console.log(`FAIL  ${name}\n      ${(e as Error).message}`);
      }
    })(),
  );
}

export function section(title: string): void {
  console.log(`--- ${title} ---`);
}

export async function summary(): Promise<void> {
  if (pending.length) await Promise.all(pending);
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}
