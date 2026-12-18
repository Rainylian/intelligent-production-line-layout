using System;
using System.IO;
using System.Text;
using System.Net;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
class Launcher {
 static string root=AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
 static Dictionary<string,byte[]> files=new Dictionary<string,byte[]>();
 static string host;
 static void Serve(object item){
  using(var client=(TcpClient)item){
   try {
    client.ReceiveTimeout=5000;client.SendTimeout=10000;
    var stream=client.GetStream();
    var reader=new StreamReader(stream,Encoding.ASCII,false,4096,true);
    string first=reader.ReadLine(); if(first==null)return;
    var a=first.Split(' ');if(a.Length!=3)return;
    string line;bool ok=false;
    for(int i=0;i<80;i++){
     line=reader.ReadLine();if(String.IsNullOrEmpty(line))break;
     if(line.StartsWith("Host:",StringComparison.OrdinalIgnoreCase))ok=line.Substring(5).Trim()==host;
    }
    string path=a[1].Split('?')[0]; if(path=="/")path="/index.html";
    byte[] content=new byte[0];
    bool hit=ok&&(a[0]=="GET"||a[0]=="HEAD")&&files.TryGetValue(path,out content);
    if(!hit)content=new byte[0];
    string mime=path.EndsWith(".js")?"text/javascript":path.EndsWith(".css")?"text/css":"text/html";
    var header=Encoding.ASCII.GetBytes("HTTP/1.1 "+(hit?"200 OK":"404 Not Found")+"\r\nContent-Type: "+mime+"; charset=utf-8\r\nContent-Length: "+content.Length+"\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
    stream.Write(header,0,header.Length);if(a[0]=="GET")stream.Write(content,0,content.Length);
   }catch(IOException){}catch(SocketException){}
  }
 }
 static int Main(string[] args){
  try{
   files.Add("/index.html",File.ReadAllBytes(Path.Combine(root,"index.html")));
   foreach(string folder in new[]{"src","vendor/three"})
    foreach(string f in Directory.GetFiles(Path.Combine(root,folder),"*",SearchOption.AllDirectories))
     if(f.EndsWith(".css")||f.EndsWith(".js"))files.Add(f.Substring(root.Length).Replace('\\','/'),File.ReadAllBytes(f));
   var server=new TcpListener(IPAddress.Loopback,4276);
   try{server.Start();}catch(SocketException){server=new TcpListener(IPAddress.Loopback,0);server.Start();}
   host="127.0.0.1:"+((IPEndPoint)server.LocalEndpoint).Port;
   var url="http://"+host+"/";
   Console.WriteLine("产线智设 V18.76    "+url+"\n保持此窗口开启，退出请按 Ctrl+C。");
   if(args.Length==0)try{Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}catch{Console.WriteLine("请复制地址到浏览器。");}
   while(true)ThreadPool.QueueUserWorkItem(Serve,server.AcceptTcpClient());
  }catch(Exception e){Console.WriteLine("请完整解压后再启动。\n"+e.Message);return 1;}
 }
}
