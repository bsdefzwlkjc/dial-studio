using System;
using System.IO;
using System.Text;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

public sealed class DialInput : NativeWindow, IDisposable {
    [StructLayout(LayoutKind.Sequential)]
    struct Device {
        public ushort page, usage;
        public uint flags;
        public IntPtr target;
        public Device(ushort p, ushort u, IntPtr h) {
            page=p; usage=u; flags=0x100; /* RIDEV_INPUTSINK */ target=h;
        }
    }
    [DllImport("user32", SetLastError=true)]
    static extern bool RegisterRawInputDevices(Device[] devices,int count,int size);
    [DllImport("user32", CharSet=CharSet.Unicode)]
    static extern uint GetRawInputDeviceInfo(IntPtr device,uint cmd,StringBuilder name,ref uint size);
    [DllImport("user32")]
    static extern uint GetRawInputData(IntPtr raw,uint cmd,byte[] data,ref uint size,int header);
    [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern SafeFileHandle CreateFile(string path,uint access,int share,IntPtr sa,int mode,int flags,IntPtr template);
    [DllImport("kernel32")]
    static extern bool CancelIoEx(SafeFileHandle file,IntPtr request);

    Device[] devices;
    FileStream stream;
    IAsyncResult pending;
    byte[] buffer=new byte[65];
    public Action<string,string> Log;
    public void Start() {
        CreateHandle(new CreateParams { Parent = new IntPtr(-3) }); // HWND_MESSAGE
        devices=new Device[]{new Device(1,6,Handle),new Device(12,1,Handle),
            new Device(1,128,Handle),new Device(1,2,Handle),new Device(13,4,Handle)};
        if(!RegisterRawInputDevices(devices,devices.Length,Marshal.SizeOf(typeof(Device))))
            throw new System.ComponentModel.Win32Exception();
        Log("status","Raw Input registered: Keyboard Consumer System Mouse Touchscreen");
        Connect();
    }
    readonly System.Diagnostics.Stopwatch clock=System.Diagnostics.Stopwatch.StartNew();
    long retryAt, quietAt;
    void Connect() {
        retryAt=clock.ElapsedMilliseconds+2000;
        try {
            HidProbe.Enumerate(Open);
            if(stream==null) Log("status","MI_03 unavailable, retry in 2s");
        } catch(Exception e) { Recover(e); }
    }
    void Recover(Exception e) {
        Log("error","MI_03 retry in 2s: "+e);
        retryAt=clock.ElapsedMilliseconds+2000;
        var old=stream;
        stream=null;
        pending=null;
        if(old!=null) {
            try { old.Dispose(); }
            catch(Exception ex) { Log("error","MI_03 close: "+ex); }
        }
    }
    void Open(string path) {
        if(stream!=null) return;
        using(var w=CreateFile(path,0x40000000,3,IntPtr.Zero,3,0,IntPtr.Zero))
            Log("status","MI_03 shared write-open "+(w.IsInvalid?"Win32="+Marshal.GetLastWin32Error():"OK"));
        var r=CreateFile(path,0x80000000,3,IntPtr.Zero,3,0x40000000,IntPtr.Zero);
        if(r.IsInvalid) { Log("status","MI_03 shared read-open Win32="+Marshal.GetLastWin32Error()); r.Dispose(); return; }
        try { stream=new FileStream(r,FileAccess.Read,65,true); }
        catch { r.Dispose(); throw; }
        Log("status","MI_03 shared read-open OK");
        Read();
        if(pending!=null) Log("status","MI_03 async read armed (65 bytes)");
    }
    void Read() {
        pending=stream.BeginRead(buffer,0,65,null,null);
        quietAt=clock.ElapsedMilliseconds+5000;
    }
    public void Pump() {
        Application.DoEvents();
        if(stream==null && clock.ElapsedMilliseconds>=retryAt) Connect();
        try {
            for(int i=0;i<64 && pending!=null && pending.IsCompleted;i++) {
                var result=pending;
                pending=null;
                int n=stream.EndRead(result);
                if(n==0) throw new EndOfStreamException("MI_03 EOF");
                Log("MI_03",BitConverter.ToString(buffer,0,n));
                Read();
            }
            if(pending!=null && clock.ElapsedMilliseconds>=quietAt) {
                Log("status","MI_03 idle, read still pending");
                quietAt=clock.ElapsedMilliseconds+5000;
            }
        } catch(Exception e) { Recover(e); }
    }
    protected override void WndProc(ref Message m) {
        if(m.Msg==0x10) return; // WM_CLOSE: lifetime is controlled by Dispose.
        if(m.Msg==0xff) {
            try { Receive(m.LParam); }
            catch(Exception e) { Log("error","Raw Input: "+e); }
        }
        base.WndProc(ref m);
    }
    void Receive(IntPtr raw) {
        int h=8+2*IntPtr.Size;
        uint size=0;
        if(GetRawInputData(raw,0x10000003,null,ref size,h)!=0 || size<h) return;
        byte[] b=new byte[size];
        if(GetRawInputData(raw,0x10000003,b,ref size,h)!=b.Length) return;
        IntPtr id=IntPtr.Size==8?new IntPtr(BitConverter.ToInt64(b,8)):new IntPtr(BitConverter.ToInt32(b,8));
        uint length=1024;
        var name=new StringBuilder((int)length);
        if(GetRawInputDeviceInfo(id,0x20000007,name,ref length)==uint.MaxValue) return;
        string path=name.ToString().ToUpperInvariant();
        if(!path.Contains("VID_FFF1&PID_00D2&")) return;
        int type=BitConverter.ToInt32(b,0);
        if(type==0 || type==1) {
            Log(type==0?"Mouse":"Keyboard",BitConverter.ToString(b,h,type==0?24:16));
        } else if(type==2 && b.Length>=h+8) {
            string channel=path.Contains("MI_02&COL01")?"Consumer":path.Contains("MI_02&COL02")?"System":
                path.Contains("MI_02&COL03")?"Touchscreen":null;
            int width=BitConverter.ToInt32(b,h), count=BitConverter.ToInt32(b,h+4);
            if(channel==null || width<=0 || count>(b.Length-h-8)/width) return;
            for(int i=0;i<count;i++) Log(channel,BitConverter.ToString(b,h+8+i*width,width));
        }
    }
    public void Dispose() {
        if(stream!=null) {
            if(pending!=null) {
                CancelIoEx(stream.SafeFileHandle,IntPtr.Zero);
                try { stream.EndRead(pending); } catch(IOException e) { if((e.HResult & 65535)!=995) Log("error","MI_03 cleanup: "+e); } catch(OperationCanceledException) {}
            }
            stream.Dispose();
        }
        if(devices!=null) {
            for(int i=0;i<devices.Length;i++) { devices[i].flags=1; devices[i].target=IntPtr.Zero; }
            RegisterRawInputDevices(devices,devices.Length,Marshal.SizeOf(typeof(Device)));
        }
        if(Handle!=IntPtr.Zero) DestroyHandle();
    }
}
