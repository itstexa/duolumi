import React,{useEffect,useState} from 'react';
import { View,Text,TextInput,Pressable,ScrollView,StyleSheet,useColorScheme,KeyboardAvoidingView,Platform,Share,Linking,useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Brand,TogetherArt } from '../src/Brand';
import { useRoom } from '../src/useRoom';
import { inviteUrl } from '../src/session';

export default function Home(){
  const dark=useColorScheme()==='dark', width=useWindowDimensions().width;
  const c=dark?{bg:'#14241F',card:'#20362F',ink:'#F6EDE0',muted:'#A9B9AD',line:'#3D554A',accent:'#F9CDA3',on:'#213C35'}:{bg:'#F7F4EC',card:'#FFFFFF',ink:'#203B34',muted:'#5A7066',line:'#D5DFD6',accent:'#24483D',on:'#FFF9EF'};
  const {room,session,status,error,busy,reaction,enter,send,leave,reconnect,setError}=useRoom();
  const params=useLocalSearchParams<{room?:string}>();
  const [name,setName]=useState(''),[roomName,setRoomName]=useState(''),[code,setCode]=useState(''),[duo,setDuo]=useState(true),[url,setUrl]=useState(''),[message,setMessage]=useState('');
  useEffect(()=>{if(typeof params.room==='string'&&/^[A-Za-z0-9_-]{24}$/.test(params.room))setCode(params.room);},[params.room]);
  const card=[styles.card,{backgroundColor:c.card,borderColor:c.line}],ink={color:c.ink},muted={color:c.muted};
  function button(label:string,onPress:()=>void,primary=false,disabled=false){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,{backgroundColor:primary?c.accent:c.card,borderColor:primary?c.accent:c.line,opacity:disabled ? 0.45 : 1}]}><Text style={{color:primary?c.on:c.ink,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;}
  function input(value:string,onChangeText:(v:string)=>void,placeholder:string,maxLength:number){return <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.muted} maxLength={maxLength} style={[styles.input,{color:c.ink,borderColor:c.line,backgroundColor:c.bg}]} />;}
  const start=(join:boolean)=>{
    if(!name.trim()){setError('Görünen adını gir.');return;}
    if(join&&!/^[A-Za-z0-9_-]{24}$/.test(code.trim())){setError('Geçerli bir oda kodu gir.');return;}
    void enter(name.trim(),join?{type:'join',id:code.trim()}:{type:'create',name:roomName.trim()||'Bizim odamız',duo});
  };
  const control=room&&(room.owner===session?.id||room.mode==='everyone');
  const share=async()=>{if(!room)return;try{const link=inviteUrl(room.id);if(Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.clipboard)await navigator.clipboard.writeText(link);else await Share.share({message:link});}catch{setError('Davet kodu: '+room.id);}};
  return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page,{maxWidth:width>=900?1040:560}]}>
    <View style={styles.header}><View style={styles.row}><Brand/><Text style={[styles.wordmark,ink]}>duolumi.</Text></View><Text accessibilityLiveRegion="polite" style={muted}>{status}</Text></View>
    {!!error&&<Text accessibilityRole="alert" style={[styles.error,{color:dark?'#FFD1BE':'#8D352B',backgroundColor:dark?'#4B302B':'#FCE7DF'}]}>{error}</Text>}
    {!room?<View style={[styles.adaptive,width>=900&&{flexDirection:'row',alignItems:'flex-start'}]}>
      <View style={{flex:1,gap:13}}><Text style={[styles.kicker,muted]}>BİRLİKTE DAHA GÜZEL</Text><Text style={[styles.hero,ink]}>Mesafe değil, anlar önemli.</Text><Text style={[styles.body,muted]}>Kısa videoları paylaş, aynı odada sohbet et ve birlikte gül.</Text><TogetherArt/><Text style={[styles.small,muted]}>TikTok  ·  Reels  ·  YouTube Shorts</Text></View>
      <View style={[card,{flex:1,gap:12}]}><Text style={[styles.title,ink]}>Kendi alanını aç.</Text><Text style={muted}>Misafir olarak başla. Hesap gerekmiyor.</Text>{input(name,setName,'Görünen adın',32)}{input(roomName,setRoomName,'Oda adı (isteğe bağlı)',60)}
        <View style={styles.row}>{button('Duo · 2 kişi',()=>setDuo(true),duo)}{button('Grup · 12 kişi',()=>setDuo(false),!duo)}</View>{button(busy?'Bağlanıyor…':'Oda oluştur',()=>start(false),true,busy)}<View style={{height:1,backgroundColor:c.line}}/><Text style={[styles.kicker,muted]}>DAVETİN Mİ VAR?</Text>{input(code,setCode,'Oda kodu',24)}{button('Odaya katıl',()=>start(true),false,busy)}
      </View>
    </View>:<>
      <View style={[card,{gap:12}]}><Text style={[styles.kicker,muted]}>{room.capacity===2?'DUO ROOM':'GROUP ROOM'} · {room.members.length}/{room.capacity}</Text><Text style={[styles.heroSmall,ink]}>{room.name}</Text><View style={styles.wrap}>{room.members.map(m=><View key={m.id} style={[styles.member,{borderColor:c.line}]}><Text style={ink}>{m.online?'●':'○'} {m.name}{m.id===room.owner?' ★':''}</Text></View>)}</View><View style={styles.wrap}>{button('Davet et',()=>void share(),true)}{button('Ayrıl',leave)}{status!=='Çevrimiçi'&&button('Yeniden bağlan',reconnect)}</View></View>
      <View style={[styles.adaptive,width>=900&&{flexDirection:'row',alignItems:'flex-start'}]}>
      <View style={{flex:1,gap:12}}>
        <View style={[card,{gap:12}]}><Text style={[styles.kicker,muted]}>ŞİMDİ İZLENİYOR</Text><TogetherArt/><Text style={[styles.title,ink]}>{room.current?room.current.provider.toUpperCase():'İlk videonu ekle'}</Text><Text style={muted}>{room.current?'Bu önizleme sürümünde native oynatıcı henüz doğrulanmadı. Videoyu kaynağında açabilirsin; oynatma zamanı takip edilmez.':'Bir bağlantıyla ortak kuyruğu başlat.'}</Text>{room.current&&button('Kaynağında aç ↗',()=>void Linking.openURL(room.current!.url).catch(()=>setError('Video açılamadı.')),true)}
        {room.current?.mode==='together'&&button(room.members.find(m=>m.id===session?.id)?.ready?'Hazır değilim':'Hazırım',()=>send({type:'ready',epoch:room.playback.epoch,ready:!room.members.find(m=>m.id===session?.id)?.ready}))}
        {!!control&&!!room.current&&button('Sıradaki video',()=>send({type:'next',revision:room.playback.revision}))}
        </View>
        <View style={[card,{gap:12}]}><Text style={[styles.title,ink]}>Kuyruk · {room.queue.length}</Text>{input(url,setUrl,'Video bağlantısı',2048)}{button('Video ekle',()=>{if(url.trim()&&send({type:'add',url:url.trim()}))setUrl('');},true,!url.trim())}{room.queue.map(m=><View key={m.key} style={[styles.queue,{borderColor:c.line}]}><Text style={[ink,{flex:1}]}>{m.provider} · {m.addedBy}</Text>{!!control&&button('Çıkar',()=>send({type:'remove',key:m.key}))}</View>)}</View>
      </View>
      <View style={[card,{flex:1,gap:12}]}><Text style={[styles.title,ink]}>Canlı sohbet</Text><Text style={muted}>{reaction||'Birlikte gülmek için bir mesaj yeter.'}</Text><View style={styles.wrap}>{['❤️','😂','😭','🔥','👏'].map(emoji=><Pressable key={emoji} accessibilityRole="button" accessibilityLabel={'Reaksiyon '+emoji} style={[styles.member,{borderColor:c.line}]} onPress={()=>send({type:'react',emoji})}><Text style={{fontSize:22}}>{emoji}</Text></Pressable>)}</View>
        <ScrollView nestedScrollEnabled style={{maxHeight:340,minHeight:100}}>{room.chat.map(m=><View key={m.id} style={[styles.message,{borderColor:c.line}]}><Text style={[styles.small,muted]}>{m.name}</Text><Text style={ink}>{m.text}</Text></View>)}</ScrollView>{input(message,setMessage,'Bir şey söyle…',500)}{button('Gönder',()=>{if(message.trim()&&send({type:'chat',text:message.trim()}))setMessage('');},true,!message.trim())}
      </View></View>
    </>}
    <Text style={[styles.small,muted,{textAlign:'center'}]}>Watch together. Laugh together. Be together.</Text>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
const styles=StyleSheet.create({page:{width:'100%',alignSelf:'center',padding:20,gap:20,paddingBottom:32},header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},row:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'},wrap:{flexDirection:'row',gap:8,flexWrap:'wrap'},wordmark:{fontSize:26,fontWeight:'900',letterSpacing:-1.5},hero:{fontSize:44,lineHeight:47,fontWeight:'800',letterSpacing:-2},heroSmall:{fontSize:30,fontWeight:'800',letterSpacing:-1},title:{fontSize:21,fontWeight:'800',letterSpacing:-.5},body:{fontSize:16,lineHeight:24},small:{fontSize:13},kicker:{fontSize:11,letterSpacing:1.8,fontWeight:'800'},adaptive:{gap:18},card:{borderWidth:1,borderRadius:20,padding:18},input:{minHeight:48,borderWidth:1,borderRadius:12,paddingHorizontal:12,fontSize:16},button:{minHeight:44,borderWidth:1,borderRadius:12,paddingHorizontal:14,paddingVertical:12,justifyContent:'center'},member:{borderWidth:1,paddingVertical:7,paddingHorizontal:10,borderRadius:20},queue:{flexDirection:'row',alignItems:'center',gap:8,borderTopWidth:1,paddingTop:8},message:{borderBottomWidth:1,paddingVertical:9,gap:4},error:{borderRadius:12,padding:12}});
