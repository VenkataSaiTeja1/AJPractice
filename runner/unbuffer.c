/* Linked into every student C program so that printf("Enter n: ") appears
   immediately, before scanf waits, even without a trailing newline. */
#include <stdio.h>
__attribute__((constructor)) static void portal_unbuffer_stdout(void) {
  setvbuf(stdout, NULL, _IONBF, 0);
}
