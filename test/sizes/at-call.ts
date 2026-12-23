/**
 * Stands between a program and the system, on Linux, and counts each call that changes something in the folder ARCHIVE.
 * At the call AT it kills the program (HOW=kill), kills it when half of a write is done (half), or lets the disk be full
 * from there on (full). Each change is written to the file TRACE.
 */
export const AT_CALL = String.raw`
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>

static int calls;
static int at_call(void) { static int at = -1; if (at < 0) at = atoi(getenv("AT")); return at; }
static char how(void) { return getenv("HOW")[0]; }
static int inside(const char *path) { const char *top = getenv("ARCHIVE"); size_t size = strlen(top); return path && !strncmp(path, top, size) && (path[size] == '/' || !path[size]); }
static const char *path_of(int fd) {
  static __thread char path[4096];
  char link[64];
  snprintf(link, sizeof link, "/proc/self/fd/%d", fd);
  ssize_t size = readlink(link, path, sizeof path - 1);
  path[size < 0 ? 0 : size] = 0;
  return path;
}
/* 0: go on. 1: the disk is full. 2: do half and die. */
static int change(const char *what, const char *path, int grows) {
  if (!inside(path)) return 0;
  int now = __atomic_add_fetch(&calls, 1, __ATOMIC_SEQ_CST);
  int at = at_call();
  if (at && now == at && how() == 'k') kill(getpid(), SIGKILL);
  if (at && now == at && how() == 'h') { if (grows == 2) return 2; kill(getpid(), SIGKILL); }
  if (at && now >= at && how() == 'f' && grows) { errno = ENOSPC; return 1; }
  static int trace = -1;
  if (trace < 0) trace = syscall(SYS_openat, AT_FDCWD, getenv("TRACE"), O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
  char line[4200];
  int size = snprintf(line, sizeof line, "%s %s\n", what, path);
  syscall(SYS_write, trace, line, size);
  return 0;
}
#define REAL(name) static __typeof__(name) *real; if (!real) real = dlsym(RTLD_NEXT, #name)
#define WRITES(what, name, last, given, all, half) ssize_t name(int fd, const void *bytes, size_t size last) { REAL(name); \
  switch (change(what, path_of(fd), 2)) { case 1: return -1; case 2: half; fsync(fd); kill(getpid(), SIGKILL); } return all; }
#define COMMA ,
WRITES("write", write, , , real(fd, bytes, size), real(fd, bytes, size / 2))
WRITES("write", pwrite, COMMA off_t from, , real(fd, bytes, size, from), real(fd, bytes, size / 2, from))
WRITES("write", pwrite64, COMMA off64_t from, , real(fd, bytes, size, from), real(fd, bytes, size / 2, from))
int ftruncate(int fd, off_t size) { REAL(ftruncate); return change("cut", path_of(fd), 0) ? -1 : real(fd, size); }
int ftruncate64(int fd, off64_t size) { REAL(ftruncate64); return change("cut", path_of(fd), 0) ? -1 : real(fd, size); }
int fsync(int fd) { REAL(fsync); return change("sync", path_of(fd), 0) ? -1 : real(fd); }
int fdatasync(int fd) { REAL(fdatasync); return change("sync", path_of(fd), 0) ? -1 : real(fd); }
int unlink(const char *path) { REAL(unlink); return !access(path, F_OK) && change("remove", path, 0) ? -1 : real(path); }
int remove(const char *path) { REAL(remove); return !access(path, F_OK) && change("remove", path, 0) ? -1 : real(path); }
int rename(const char *from, const char *to) { REAL(rename); return change("name", to, 0) ? -1 : real(from, to); }
int mkdir(const char *path, mode_t mode) { REAL(mkdir); return access(path, F_OK) && change("folder", path, 1) ? -1 : real(path, mode); }
static int opens(const char *path, int flags) { return (flags & O_CREAT) && access(path, F_OK) && change("make", path, 1); }
#define OPENS(name) int name(const char *path, int flags, ...) { REAL(name); va_list rest; va_start(rest, flags); int mode = va_arg(rest, int); va_end(rest); \
  return opens(path, flags) ? -1 : real(path, flags, mode); }
OPENS(open)
OPENS(open64)
`;
