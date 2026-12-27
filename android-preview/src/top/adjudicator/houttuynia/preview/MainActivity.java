package top.adjudicator.houttuynia.preview;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.view.View;
import android.widget.*;
import android.graphics.Color;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private static final String ORIGIN="https://www.adjudicator.top";
    private static final String HOME=ORIGIN+"/friends/app";
    private static final int PICK=41, SAVE=42;
    private static final long MAX=105L*1024*1024;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private WebMessagePort channel;
    private File temp;
    private OutputStream stream;
    private long expected, received;
    private String exportType, exportName;
    private boolean saving;
    private boolean error=false;
    private String script;
    private static boolean trusted(Uri u) {
        return u!=null && "https".equals(u.getScheme()) && "www.adjudicator.top".equals(u.getHost()) && (u.getPort()==-1||u.getPort()==443) && u.getUserInfo()==null;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        File[] old=getCacheDir().listFiles((dir,name)->name.startsWith("export-")&&name.endsWith(".tmp"));
        if(old!=null)for(File file:old)file.delete();
        getWindow().setStatusBarColor(Color.rgb(248,247,250));
        getWindow().setNavigationBarColor(Color.rgb(248,247,250));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        try(InputStream in=getAssets().open("export.js");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1)out.write(b,0,n);script=new String(out.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException e){script="";}
        web=new WebView(this);setContentView(web);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();if(trusted(u))return false;
                return true;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){
                error=false;closeChannel();
            }
            @Override public void onPageFinished(WebView v,String url){
                if(!error && "/friends/app".equals(Uri.parse(url).getPath()) && trusted(Uri.parse(url)) && trusted(Uri.parse(v.getUrl()==null?"":v.getUrl())))setupExport(v);
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame()){error=true;new AlertDialog.Builder(MainActivity.this).setTitle("暂时无法连接").setMessage("请检查网络，稍后重试。").setPositiveButton("重试",(d,w)->web.loadUrl(HOME)).setNegativeButton("关闭",null).show();}
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(chooser!=null)chooser.onReceiveValue(null);
                if(!trusted(Uri.parse(v.getUrl()==null?"":v.getUrl()))){cb.onReceiveValue(null);return true;}
                chooser=cb;
                Intent i=new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] types=p.getAcceptTypes();
                boolean json=false, images=false;
                if(types!=null)for(String t:types){if(t==null)continue;if(t.contains("json"))json=true;if(t.contains("image")||t.matches(".*\\.(heic|heif|jpg|jpeg|png|webp).*"))images=true;}
                i.setType(json&&!images?"application/json":"image/*");
                if(json&&images){i.setType("*/*");i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","application/json"});}
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                try{startActivityForResult(i,PICK);}catch(ActivityNotFoundException e){chooser.onReceiveValue(null);chooser=null;toast("未找到系统文件选择器");}return true;
            }
        });
        web.setDownloadListener((u,ua,disp,mime,len)->toast("请通过应用内的保存按钮重新保存。"));
        web.loadUrl(HOME);
    }
    private void setupExport(WebView v){
        if(channel!=null||script.isEmpty())return;
        WebMessagePort[] pair=v.createWebMessageChannel();channel=pair[0];
        channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort port,WebMessage message){handle(port,message.getData());}
        });
        v.evaluateJavascript(script,result->{
            if(channel==pair[0]&&trusted(Uri.parse(v.getUrl()==null?"":v.getUrl())))v.postWebMessage(new WebMessage("ht-preview-export-v1",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
            else try{pair[1].close();}catch(Exception ignored){}
        });
    }
    private void reply(WebMessagePort p,boolean ok,String message){
        try{JSONObject o=new JSONObject();o.put("ok",ok);o.put("error",message);p.postMessage(new WebMessage(o.toString()));}catch(Exception ignored){}
    }
    private void handle(WebMessagePort p,String msg){
        if(p!=channel||!trusted(Uri.parse(web.getUrl()==null?"":web.getUrl())))return;
        try{
            if(msg==null||msg.length()>30000)throw new IOException("数据格式无效");
            JSONObject o=new JSONObject(msg);String op=o.getString("op");
            if("abort".equals(op)){if(!saving)clear();return;}
            if(saving)throw new IOException("请先完成上一次保存");
            switch(op){
                case "start":
                    clear();expected=o.getLong("size");exportType=o.getString("type");
                    if(expected<1||expected>MAX||!exportType.matches("image/png|image/jpeg|application/json"))throw new IOException("文件大小或格式不受支持");
                    String suffix=exportType.equals("image/jpeg")?".jpg":exportType.equals("image/png")?".png":".json";
                    exportName=o.optString("name","鱼腥草研究所").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_");
                    if(exportName.length()>80)exportName=exportName.substring(0,80);
                    if(!exportName.toLowerCase(java.util.Locale.ROOT).endsWith(suffix))exportName+=suffix;
                    temp=File.createTempFile("export-", ".tmp",getCacheDir());stream=new FileOutputStream(temp);break;
                case "chunk":
                    if(stream==null)throw new IOException("未开始保存");
                    byte[] data=Base64.decode(o.getString("data"),Base64.DEFAULT);
                    if(data.length>16384||received+data.length>expected)throw new IOException("数据大小不一致");
                    stream.write(data);received+=data.length;break;
                case "finish":
                    if(stream==null||received!=expected)throw new IOException("文件未完整接收");
                    stream.close();stream=null;
                    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(exportType).putExtra(Intent.EXTRA_TITLE,exportName);
                    saving=true;try{startActivityForResult(i,SAVE);}catch(Exception ex){saving=false;throw ex;}break;
                default:throw new IOException("未知操作");
            }
            reply(p,true,"");
        }catch(Exception e){if(!saving)clear();reply(p,false,"无法保存，请重试");}
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(req==PICK&&chooser!=null){
            ArrayList<Uri> uris=new ArrayList<>();
            if(result==RESULT_OK&&data!=null){
                ClipData clip=data.getClipData();if(clip!=null){for(int j=0;j<Math.min(clip.getItemCount(),50);j++)addUri(uris,clip.getItemAt(j).getUri());}
                else addUri(uris,data.getData());
            }
            chooser.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));chooser=null;
        }else if(req==SAVE&&saving){
            saving=false;
            if(result==RESULT_OK&&data!=null&&data.getData()!=null&&temp!=null){
                try(InputStream in=new FileInputStream(temp);OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                    if(out==null)throw new IOException();byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);toast("已保存到所选位置");
                }catch(Exception e){toast("保存失败，请重试");}
            }
            clear();
        }
    }
    private void addUri(ArrayList<Uri> uris,Uri u){if(u!=null&&"content".equals(u.getScheme())&&!getPackageName().equals(u.getAuthority()))uris.add(u);}
    private void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();}
    private void clear(){if(stream!=null)try{stream.close();}catch(Exception ignored){}stream=null;if(temp!=null)temp.delete();temp=null;received=0;expected=0;}
    private void closeChannel(){if(channel!=null){try{channel.close();}catch(Exception ignored){}channel=null;}if(!saving)clear();}
    @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){closeChannel();clear();if(chooser!=null)chooser.onReceiveValue(null);web.destroy();super.onDestroy();}
}
