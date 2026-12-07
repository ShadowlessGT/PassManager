package com.shadowlessstudios.passwordmanager;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.provider.Settings;
import android.net.wifi.WifiNetworkSuggestion;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import java.util.ArrayList;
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
    /** Opens the system UI. It never requests or receives saved credentials. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
            resolveStatus(call,"opened");
        } catch(Exception ignored) { resolveStatus(call,"unavailable"); }
    }

    /** User-confirmed Android saved-network handoff. No background suggestions,
     * no password retrieval, no claim of a successful Wi-Fi association. */
    @PluginMethod
    public void connect(PluginCall call) {
        if(Build.VERSION.SDK_INT<30){resolveStatus(call,"unsupported");return;}
        String ssid=call.getString("ssid","");
        String security=call.getString("security","");
        String password=call.getString("password","");
        boolean hidden=Boolean.TRUE.equals(call.getBoolean("hidden",false));
        if(ssid.isEmpty()||ssid.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>32){
            resolveStatus(call,"invalid");return;
        }
        try {
            WifiNetworkSuggestion.Builder builder=new WifiNetworkSuggestion.Builder()
                .setSsid(ssid).setIsHiddenSsid(hidden);
            switch(security) {
                case "WPA": builder.setWpa2Passphrase(password);break;
                case "SAE": builder.setWpa3Passphrase(password);break;
                case "nopass": if(!password.isEmpty()){resolveStatus(call,"invalid");return;}break;
                default: resolveStatus(call,"unsupported");return;
            }
            ArrayList<WifiNetworkSuggestion> list=new ArrayList<>();
            list.add(builder.build());
            Intent intent=new Intent(Settings.ACTION_WIFI_ADD_NETWORKS);
            intent.putParcelableArrayListExtra(Settings.EXTRA_WIFI_NETWORK_LIST,list);
            startActivityForResult(call,intent,"connectResult");
        }catch(IllegalArgumentException ignored){resolveStatus(call,"invalid");}
         catch(Exception ignored){resolveStatus(call,"unavailable");}
    }
    @ActivityCallback
    private void connectResult(PluginCall call, ActivityResult result) {
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK){resolveStatus(call,"cancelled");return;}
        Intent data=result.getData();
        ArrayList<Integer> codes=data==null?null:data.getIntegerArrayListExtra(Settings.EXTRA_WIFI_NETWORK_RESULT_LIST);
        if(codes==null||codes.size()!=1){resolveStatus(call,"unconfirmed");return;}
        int code=codes.get(0);
        if(code==Settings.ADD_WIFI_RESULT_SUCCESS)resolveStatus(call,"saved");
        else if(code==Settings.ADD_WIFI_RESULT_ALREADY_EXISTS)resolveStatus(call,"exists");
        else resolveStatus(call,"failed");
    }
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
