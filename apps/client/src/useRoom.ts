import { useCallback,useEffect,useRef,useState } from 'react';
import { AppState } from 'react-native';
import { openSession,openSocket,type Session,type Room,type Event } from './session';

export function useRoom(){
  const [room,setRoom]=useState<Room|null>(null),[session,setSession]=useState<Session|null>(null),[status,setStatus]=useState('Çevrimdışı'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reaction,setReaction]=useState('');
  const socket=useRef<WebSocket|null>(null),sessionRef=useRef<Session|null>(null),roomId=useRef<string|null>(null),pending=useRef<Event|null>(null),retry=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null),active=useRef(true),starting=useRef(false);
  const clear=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;};
  const disconnect=()=>{clear();const ws=socket.current;socket.current=null;ws?.close();};
  const connect=useCallback(function connect(){
    if(!active.current||!sessionRef.current||socket.current)return;
    clear();setStatus('Bağlanıyor…');
    let ws:WebSocket;
    try{ws=openSocket(sessionRef.current);}catch(e){setError(String(e));setStatus('Çevrimdışı');setBusy(false);starting.current=false;return;}
    socket.current=ws;
    ws.onopen=()=>{
      if(socket.current!==ws)return;
      setStatus('Çevrimiçi');
      const action=roomId.current?{type:'join',id:roomId.current}:pending.current;
      if(action){ws.send(JSON.stringify(action));pending.current=null;}
    };
    ws.onmessage=e=>{
      if(socket.current!==ws)return;
      try{
        const event=JSON.parse(String(e.data));
        if(event.type==='snapshot'&&event.room&&typeof event.room.id==='string'){
          retry.current=0;roomId.current=event.room.id;setRoom(prev=>prev?.id===event.room.id&&prev.seq>event.room.seq?prev:event.room);setBusy(false);starting.current=false;
        }else if(event.type==='left'){roomId.current=null;setRoom(null);setBusy(false);starting.current=false;}
        else if(event.type==='error'){setError(String(event.message));setBusy(false);starting.current=false;if(event.message==='Oda bulunamadı veya süresi doldu.'){roomId.current=null;setRoom(null);}}
        else if(event.type==='reaction')setReaction(String(event.emoji)+' '+String(event.name));
      }catch{setError('Geçersiz sunucu mesajı.');}
    };
    ws.onclose=e=>{
      if(socket.current!==ws)return;socket.current=null;setStatus('Bağlantı kesildi');
      if(e.code===4001||!active.current){setBusy(false);starting.current=false;return;}
      if(!roomId.current&&!pending.current){setBusy(false);starting.current=false;setError('Bağlantı kapandı; işlemin sonucunu doğrulamak için tekrar dene.');return;}
      if(retry.current>=5){setBusy(false);starting.current=false;setError('Bağlantı kurulamadı. Yeniden bağlanmayı dene.');return;}
      timer.current=setTimeout(connect,Math.min(10000,500*2**retry.current++));
    };
    ws.onerror=()=>{if(socket.current===ws)setStatus('Bağlantı hatası');};
  },[]);
  useEffect(()=>{
    active.current=true;
    const sub=AppState.addEventListener('change',state=>{
      active.current=state==='active';
      if(!active.current){disconnect();setStatus('Beklemede');}
      else if(roomId.current||pending.current){retry.current=0;connect();}
    });
    return()=>{active.current=false;sub.remove();disconnect();};
  },[connect]);
  const enter=async(name:string,action:Event)=>{
    if(starting.current||roomId.current)return;
    starting.current=true;setBusy(true);setError('');
    try{
      const s=await openSession(name);if(!active.current){starting.current=false;setBusy(false);return;}
      setSession(s);sessionRef.current=s;pending.current=action;retry.current=0;
      if(socket.current?.readyState===WebSocket.OPEN){socket.current.send(JSON.stringify(action));pending.current=null;}else{disconnect();connect();}
    }catch(e){setError(e instanceof Error?e.message:'Oturum açılamadı.');starting.current=false;setBusy(false);}
  };
  const send=(event:Event)=>{
    if(socket.current?.readyState!==WebSocket.OPEN){setError('Bağlantı kuruluyor.');return false;}
    socket.current.send(JSON.stringify(event));return true;
  };
  const leave=()=>{
    if(!send({type:'leave'})){roomId.current=null;pending.current=null;disconnect();setRoom(null);setBusy(false);starting.current=false;}
  };
  const reconnect=()=>{setError('');retry.current=0;disconnect();connect();};
  return {room,session,status,error,busy,reaction,enter,send,leave,reconnect,setError};
}
