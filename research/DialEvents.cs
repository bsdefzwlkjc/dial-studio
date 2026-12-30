using System;
using System.Collections.Concurrent;
using System.Reflection;

// PowerShell 5.1 Register-ObjectEvent does not support WinRT events.
public sealed class DialEvents {
    public readonly ConcurrentQueue<Tuple<DateTimeOffset,object>> Queue =
        new ConcurrentQueue<Tuple<DateTimeOffset,object>>();
    [System.Runtime.InteropServices.ComImport, System.Runtime.InteropServices.Guid("905a0fef-bc53-11df-8c49-001e4fc686da"),
     System.Runtime.InteropServices.InterfaceType(System.Runtime.InteropServices.ComInterfaceType.InterfaceIsIUnknown)]
    interface IBufferByteAccess { void Buffer(out IntPtr address); }
    public static byte[] Bytes(object buffer,int length) {
        IntPtr p;
        ((IBufferByteAccess)buffer).Buffer(out p);
        var bytes=new byte[length];
        System.Runtime.InteropServices.Marshal.Copy(p,bytes,0,length);
        GC.KeepAlive(buffer);
        return bytes;
    }
    object source, token;
    MethodInfo remove;
    public void Attach(object characteristic, Type type) {
        source=characteristic;
        var add=type.GetMethod("add_ValueChanged");
        remove=type.GetMethod("remove_ValueChanged");
        var handler=Delegate.CreateDelegate(add.GetParameters()[0].ParameterType,
            this,GetType().GetMethod("Receive"));
        token=add.Invoke(source,new object[]{handler});
    }
    public void Receive(object sender,object args) {
        Queue.Enqueue(Tuple.Create(DateTimeOffset.Now,args));
    }
    public void Detach() {
        if(token!=null) remove.Invoke(source,new object[]{token});
        token=null;
    }
}

