"""Native Windows common dialogs. No Tk runtime needed."""
import ctypes as ct
from ctypes import wintypes as wt

class OpenFile(ct.Structure):
    _fields_=[('size',wt.DWORD),('owner',wt.HWND),('instance',wt.HINSTANCE),('filter',wt.LPCWSTR),
              ('custom',wt.LPWSTR),('customLen',wt.DWORD),('index',wt.DWORD),('file',wt.LPWSTR),
              ('maxFile',wt.DWORD),('titleBuf',wt.LPWSTR),('maxTitle',wt.DWORD),('initialDir',wt.LPCWSTR),
              ('title',wt.LPCWSTR),('flags',wt.DWORD),('offset',wt.WORD),('extOffset',wt.WORD),
              ('ext',wt.LPCWSTR),('customData',ct.c_ssize_t),('hook',ct.c_void_p),('template',wt.LPCWSTR),
              ('reserved',ct.c_void_p),('dwReserved',wt.DWORD),('flagsEx',wt.DWORD)]
class Browse(ct.Structure):
    _fields_=[('owner',wt.HWND),('root',ct.c_void_p),('display',wt.LPWSTR),('title',wt.LPCWSTR),
              ('flags',wt.UINT),('callback',ct.c_void_p),('param',ct.c_ssize_t),('image',ct.c_int)]

def dialog(kind,name=''):
    user=ct.windll.user32
    user.GetForegroundWindow.restype=wt.HWND
    hwnd=user.GetForegroundWindow()
    buf=ct.create_unicode_buffer(32768)
    if kind=='folder':
        obj=Browse(owner=hwnd,title='选择输出目录，自动新建工程子目录',display=ct.cast(buf,wt.LPWSTR),flags=0x51)
        sh=ct.windll.shell32
        sh.SHBrowseForFolderW.restype=ct.c_void_p
        ole=ct.windll.ole32
        hr=ole.OleInitialize(None)
        try:
            item=sh.SHBrowseForFolderW(ct.byref(obj))
            if not item:return ''
            try:
                if sh.SHGetPathFromIDListW(ct.c_void_p(item),buf):return buf.value
                raise ValueError('请选择本机文件夹')
            finally:ole.CoTaskMemFree(ct.c_void_p(item))
        finally:
            if hr in [0,1]:ole.OleUninitialize()
    ext,title={'model':('model3.json','打开运行包中的模型'),'profile':('json','读取配置'),'save':('json','另存配置'),'image':('png','导出当前画面'),'source':('psd2live','选择与预览匹配的原始工程')}[kind]
    saving=kind in ['image','save']
    if saving:buf.value=name+'.'+ext
    obj=OpenFile(size=ct.sizeof(OpenFile),owner=hwnd,title=title,
                 filter=f'{title} (*.{ext})\0*.{ext}\0\0',index=1,
                 file=ct.cast(buf,wt.LPWSTR),maxFile=len(buf),ext=ext,
                 flags=0x80000|0x800|0x8|0x4|(0x2 if saving else 0x1000))
    lib=ct.windll.comdlg32
    fun=lib.GetSaveFileNameW if saving else lib.GetOpenFileNameW
    if fun(ct.byref(obj)):return buf.value
    err=lib.CommDlgExtendedError()
    if err:raise OSError('Windows 文件选择器错误 '+str(err))
    return ''
