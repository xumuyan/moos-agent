import { mount, signal, Text, View } from 'nsh';
import { Button, Input } from 'nsh/base';
import { DesktopModelPicker } from './DesktopModelPicker';
const locked=signal(false), choice=signal({modelId:'one',reasoningEffort:'high'}), calls=signal(0);
mount(()=> <View style={{padding:40,gap:16}}><Input testID="focus-input" placeholder="输入" style={{height:32,minWidth:180}}/><Button testID="lock-picker" onPress={()=>locked.set(!locked())}><Text>锁定状态</Text></Button><DesktopModelPicker scope="fixture" models={[{id:'one',label:'模型一',reasoning:{defaultId:'high',levels:[{id:'high',label:'高'},{id:'low',label:'低'}]}},{id:'two',label:'模型二'}]} choice={choice()} disabled={false} locked={locked()} dark={false} art={false} onChange={c=>{choice.set({...c,reasoningEffort:c.reasoningEffort??''});calls.set(calls()+1)}}/><Text>{'选择次数 '+calls()}</Text></View>);
