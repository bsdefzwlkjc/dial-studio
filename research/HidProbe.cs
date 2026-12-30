using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class HidProbe {
 [StructLayout(LayoutKind.Sequential)]
 struct Entry { public int size; public Guid guid; public int flags; public IntPtr reserved; }
 [StructLayout(LayoutKind.Sequential)]
 struct Caps {
  public ushort usage, page, input, output, feature;
  [MarshalAs(UnmanagedType.ByValArray,SizeConst=27)] public ushort[] other;
 }
 [DllImport("hid.dll")] static extern void HidD_GetHidGuid(out Guid guid);
 [DllImport("hid.dll")] static extern bool HidD_GetPreparsedData(SafeFileHandle handle,out IntPtr data);
 [DllImport("hid.dll")] static extern bool HidD_FreePreparsedData(IntPtr data);
 [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr data,out Caps caps);
 [DllImport("setupapi.dll",SetLastError=true)] static extern IntPtr SetupDiGetClassDevsW(ref Guid guid,IntPtr id,IntPtr hwnd,int flags);
 [DllImport("setupapi.dll",SetLastError=true)] static extern bool SetupDiEnumDeviceInterfaces(IntPtr set,IntPtr dev,ref Guid guid,int index,ref Entry entry);
 [DllImport("setupapi.dll",SetLastError=true)] static extern bool SetupDiGetDeviceInterfaceDetailW(IntPtr set,ref Entry entry,IntPtr detail,int size,out int needed,IntPtr dev);
 [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern SafeFileHandle CreateFile(string path,uint access,int share,IntPtr security,int mode,int flags,IntPtr template);

 public static void Run() { Enumerate(null); }

 public static void Enumerate(Action<string> vendor) {
  Guid guid;
  HidD_GetHidGuid(out guid);
  IntPtr set = SetupDiGetClassDevsW(ref guid,IntPtr.Zero,IntPtr.Zero,0x12);
  if (set == new IntPtr(-1)) throw new System.ComponentModel.Win32Exception();
  int count = 0;
  try {
   for (int index = 0; ; index++) {
    var entry = new Entry { size = Marshal.SizeOf(typeof(Entry)) };
    if (!SetupDiEnumDeviceInterfaces(set,IntPtr.Zero,ref guid,index,ref entry)) {
     if (Marshal.GetLastWin32Error() == 259) break;
     throw new System.ComponentModel.Win32Exception();
    }
    int needed;
    SetupDiGetDeviceInterfaceDetailW(set,ref entry,IntPtr.Zero,0,out needed,IntPtr.Zero);
    if (needed == 0) throw new System.ComponentModel.Win32Exception();
    IntPtr detail = Marshal.AllocHGlobal(needed);
    try {
     Marshal.WriteInt32(detail,IntPtr.Size == 8 ? 8 : 6);
     if (!SetupDiGetDeviceInterfaceDetailW(set,ref entry,detail,needed,out needed,IntPtr.Zero))
      throw new System.ComponentModel.Win32Exception();
     string path = Marshal.PtrToStringUni(IntPtr.Add(detail,4));
     if (path.IndexOf("vid_fff1&pid_00d2&",StringComparison.OrdinalIgnoreCase) < 0) continue;
     count++;
     if (vendor == null) Inspect(path);
     else if (path.IndexOf("&mi_03",StringComparison.OrdinalIgnoreCase) >= 0) {
      using (var h = CreateFile(path,0,3,IntPtr.Zero,3,0,IntPtr.Zero)) {
       IntPtr data;
       if (!h.IsInvalid && HidD_GetPreparsedData(h,out data)) {
        try {
         Caps caps;
         if (HidP_GetCaps(data,out caps) == 0x00110000 && caps.page == 0xfffe &&
             caps.usage == 1 && caps.input == 65) vendor(path);
        } finally { HidD_FreePreparsedData(data); }
       }
      }
     }
    } finally { Marshal.FreeHGlobal(detail); }
   }
  } finally { SetupDiDestroyDeviceInfoList(set); }
  Console.WriteLine("USB collections: {0}",count);
 }

 static void Inspect(string path) {
  string name = path.Split('#')[1].ToLowerInvariant();
  using (var handle = CreateFile(path,0,3,IntPtr.Zero,3,0,IntPtr.Zero)) {
   IntPtr data;
   if (handle.IsInvalid) Console.WriteLine("{0}: metadata-open Win32={1}",name,Marshal.GetLastWin32Error());
   else if (!HidD_GetPreparsedData(handle,out data)) Console.WriteLine("{0}: preparsed data unavailable",name);
   else {
    try {
     Caps caps;
     int status = HidP_GetCaps(data,out caps);
     if (status == 0x00110000)
      Console.WriteLine("{0} page=0x{1:X4} usage=0x{2:X4} input={3} output={4} feature={5}",
        name,caps.page,caps.usage,caps.input,caps.output,caps.feature);
     else Console.WriteLine("{0}: HidP_GetCaps=0x{1:X8}",name,status);
    } finally { HidD_FreePreparsedData(data); }
   }
  }
  if (name.Contains("&mi_03")) {
   using (var handle = CreateFile(path,0x80000000,3,IntPtr.Zero,3,0,IntPtr.Zero)) {
    if (handle.IsInvalid) Console.WriteLine("MI_03 shared read-open Win32={0}",Marshal.GetLastWin32Error());
    else Console.WriteLine("MI_03 shared read-open OK");
   }
  }
 }
}

