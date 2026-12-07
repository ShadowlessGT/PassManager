package com.shadowlessstudios.passwordmanager;

import android.Manifest;
import android.content.Context;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Reads only the currently connected SSID, on explicit foreground request.
 * No network scans, location coordinates, saved configurations or passwords. */
@CapacitorPlugin(name="ParolaWifi", permissions={
    @Permission(alias="wifiLocation", strings={Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION})
})
public class ParolaWifiPlugin extends Plugin {
    @PluginMethod
    public void current(PluginCall call) {
        if (getPermissionState("wifiLocation") != PermissionState.GRANTED) {
            if (Boolean.TRUE.equals(call.getBoolean("requestPermission",false))) {
                requestPermissionForAlias("wifiLocation",call,"wifiPermissionResult");
            } else resolveStatus(call,"permission");
            return;
        }
        readCurrent(call);
    }
    @PermissionCallback
    private void wifiPermissionResult(PluginCall call) {
        if(getPermissionState("wifiLocation") != PermissionState.GRANTED) resolveStatus(call,"permission");
        else readCurrent(call);
    }
    private void resolveStatus(PluginCall call,String status) {
        JSObject out=new JSObject();out.put("status",status);call.resolve(out);
    }
    @SuppressWarnings("deprecation")
    private void readCurrent(PluginCall call) {
        try {
            WifiManager manager=(WifiManager)getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if(manager==null||!manager.isWifiEnabled()){resolveStatus(call,"disconnected");return;}
            WifiInfo info=manager.getConnectionInfo();
            if(info==null){resolveStatus(call,"disconnected");return;}
            String ssid=info.getSSID();
            if(ssid==null||ssid.isEmpty()||WifiManager.UNKNOWN_SSID.equals(ssid)){resolveStatus(call,"unavailable");return;}
            if(ssid.length()>=2&&ssid.startsWith("\"")&&ssid.endsWith("\""))ssid=ssid.substring(1,ssid.length()-1);
            String security="unknown";
            if(Build.VERSION.SDK_INT>=31){
                switch(info.getCurrentSecurityType()){
                    case WifiInfo.SECURITY_TYPE_OPEN: security="nopass";break;
                    case WifiInfo.SECURITY_TYPE_WEP: security="WEP";break;
                    case WifiInfo.SECURITY_TYPE_PSK: security="WPA";break;
                    case WifiInfo.SECURITY_TYPE_SAE: security="SAE";break;
                    default: break;
                }
            }
            JSObject out=new JSObject();out.put("status","ok");out.put("ssid",ssid);out.put("security",security);call.resolve(out);
        }catch(Exception ignored){resolveStatus(call,"unavailable");}
    }
}
