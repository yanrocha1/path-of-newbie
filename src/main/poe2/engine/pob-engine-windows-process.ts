import koffi from 'koffi'

type WindowsMemoryCounters = {
  readonly WorkingSetSize: number | bigint
  readonly PeakWorkingSetSize: number | bigint
  readonly PrivateUsage: number | bigint
}

/** What Node does not do for its own process, from kernel32.dll. */
export function loadWindowsProcess(): {
  /** Where PoB's DLLs find each other. */
  setDllDirectory: (dir: string) => void
  readMemory: () => WindowsMemoryCounters | null
  /** Windows refuses it what goes past this. */
  limitMemory: (bytes: number) => boolean
  /** When that process ends, for whatever reason, this one does too. */
  endWith: (parentPid: number) => boolean
} {
  const kernel32 = koffi.load('kernel32.dll')
  const SetDllDirectoryW = kernel32.func('bool __stdcall SetDllDirectoryW(const str16 lpPathName)')
  const GetCurrentProcess = kernel32.func('void* __stdcall GetCurrentProcess()')
  const PMC_EX = koffi.struct('PROCESS_MEMORY_COUNTERS_EX', {
    cb: 'uint32',
    PageFaultCount: 'uint32',
    PeakWorkingSetSize: 'uintptr',
    WorkingSetSize: 'uintptr',
    QuotaPeakPagedPoolUsage: 'uintptr',
    QuotaPagedPoolUsage: 'uintptr',
    QuotaPeakNonPagedPoolUsage: 'uintptr',
    QuotaNonPagedPoolUsage: 'uintptr',
    PagefileUsage: 'uintptr',
    PeakPagefileUsage: 'uintptr',
    PrivateUsage: 'uintptr'
  })
  const K32GetProcessMemoryInfo = kernel32.func(
    'bool __stdcall K32GetProcessMemoryInfo(void* hProcess, _Out_ PROCESS_MEMORY_COUNTERS_EX* ppsmemCounters, uint32 cb)'
  )
  const CreateJobObjectW = kernel32.func(
    'void* __stdcall CreateJobObjectW(void* attrs, void* name)'
  )
  const SetInformationJobObject = kernel32.func(
    'bool __stdcall SetInformationJobObject(void* job, int kind, const uint8_t* info, uint32 size)'
  )
  const AssignProcessToJobObject = kernel32.func(
    'bool __stdcall AssignProcessToJobObject(void* job, void* process)'
  )
  const OpenProcess = kernel32.func(
    'void* __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'
  )
  const GetModuleHandleW = kernel32.func('void* __stdcall GetModuleHandleW(const str16 name)')
  const GetProcAddress = kernel32.func(
    'void* __stdcall GetProcAddress(void* library, const char* name)'
  )
  const RegisterWaitForSingleObject = kernel32.func(
    'bool __stdcall RegisterWaitForSingleObject(_Out_ void** wait, void* object, void* callback, intptr context, uint32 ms, uint32 flags)'
  )
  return {
    limitMemory: (bytes) => {
      // JOBOBJECT_EXTENDED_LIMIT_INFORMATION: LimitFlags is at 16 and ProcessMemoryLimit at 112.
      const limits = Buffer.alloc(144)
      const [LIMIT_PROCESS_MEMORY, EXTENDED_LIMITS] = [0x100, 9]
      limits.writeUInt32LE(LIMIT_PROCESS_MEMORY, 16)
      limits.writeBigUInt64LE(BigInt(bytes), 112)
      const job = CreateJobObjectW(null, null)
      return (
        Boolean(job) &&
        SetInformationJobObject(job, EXTENDED_LIMITS, limits, limits.length) &&
        AssignProcessToJobObject(job, GetCurrentProcess())
      )
    },
    endWith: (parentPid) => {
      const [SYNCHRONIZE, THIS_PROCESS, FOR_EVER, ONCE_IN_WAIT_THREAD] = [
        0x100000,
        -1,
        -1 >>> 0,
        0xc
      ]
      const parent = OpenProcess(SYNCHRONIZE, false, parentPid)
      // Windows calls `TerminateProcess(this process, 0)` by itself: a calculation never lets a listener of ours run.
      const end = GetProcAddress(GetModuleHandleW('kernel32.dll'), 'TerminateProcess')
      return (
        Boolean(parent && end) &&
        RegisterWaitForSingleObject(
          [null],
          parent,
          end,
          THIS_PROCESS,
          FOR_EVER,
          ONCE_IN_WAIT_THREAD
        )
      )
    },
    setDllDirectory: (dir) => {
      SetDllDirectoryW(dir)
    },
    readMemory: () => {
      const pmc = {
        cb: koffi.sizeof(PMC_EX),
        WorkingSetSize: 0,
        PeakWorkingSetSize: 0,
        PrivateUsage: 0
      }
      return K32GetProcessMemoryInfo(GetCurrentProcess(), pmc, pmc.cb) ? pmc : null
    }
  }
}
