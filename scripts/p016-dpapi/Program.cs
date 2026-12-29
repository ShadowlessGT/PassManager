using System.Security.Cryptography;
using System.Text;
using System.Runtime.InteropServices;

if (args.Length != 1 || (args[0] != "protect" && args[0] != "unprotect")) return 1;
byte[] input = Array.Empty<byte>();
byte[] output = Array.Empty<byte>();
try {
    var text = Console.In.ReadToEnd();
    input = args[0] == "protect" ? Encoding.UTF8.GetBytes(text) : Convert.FromBase64String(text);
    output = Transform(input, args[0] == "protect");
    Console.Write(args[0] == "protect" ? Convert.ToBase64String(output) : Encoding.UTF8.GetString(output));
    return 0;
} catch { return 1; }
finally { CryptographicOperations.ZeroMemory(input); CryptographicOperations.ZeroMemory(output); }

static byte[] Transform(byte[] bytes, bool protect) {
    var input = new Blob { Size = bytes.Length, Data = Marshal.AllocHGlobal(bytes.Length) };
    Blob output = default;
    try {
        Marshal.Copy(bytes, 0, input.Data, bytes.Length);
        bool ok = protect
            ? Native.CryptProtectData(ref input, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 1, out output)
            : Native.CryptUnprotectData(ref input, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 1, out output);
        if (!ok) throw new CryptographicException();
        var result = new byte[output.Size];
        Marshal.Copy(output.Data, result, 0, result.Length);
        return result;
    } finally {
        for (int i = 0; i < input.Size; i++) Marshal.WriteByte(input.Data, i, 0);
        Marshal.FreeHGlobal(input.Data);
        if (output.Data != IntPtr.Zero) {
            for (int i = 0; i < output.Size; i++) Marshal.WriteByte(output.Data, i, 0);
            Native.LocalFree(output.Data);
        }
    }
}

[StructLayout(LayoutKind.Sequential)]
struct Blob { public int Size; public IntPtr Data; }
static class Native {
    [DllImport("crypt32.dll", SetLastError = true)]
    public static extern bool CryptProtectData(ref Blob input, IntPtr description, IntPtr entropy, IntPtr reserved, IntPtr prompt, int flags, out Blob output);
    [DllImport("crypt32.dll", SetLastError = true)]
    public static extern bool CryptUnprotectData(ref Blob input, IntPtr description, IntPtr entropy, IntPtr reserved, IntPtr prompt, int flags, out Blob output);
    [DllImport("kernel32.dll")]
    public static extern IntPtr LocalFree(IntPtr memory);
}
